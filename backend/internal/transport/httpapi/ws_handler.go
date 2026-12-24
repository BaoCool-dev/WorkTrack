package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"time"

	"github.com/coder/websocket"
	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// BoardHub là phòng realtime theo dự án (cài đặt: realtime.Hub).
// Khai báo ở nơi dùng để tầng transport không import infrastructure.
type BoardHub interface {
	// Join trả kênh nhận sự kiện đã mã hóa JSON và hàm rời phòng. Kênh bị đóng khi client quá chậm hoặc mất quyền vào phòng.
	// name là họ tên người mở bảng, gửi kèm presence cho cả phòng.
	Join(projectID, userID uuid.UUID, name string) (<-chan []byte, func())
}

// UserNameReader đọc họ tên một tài khoản (cài đặt: postgres.UserRepo).
type UserNameReader interface {
	GetByID(ctx context.Context, id uuid.UUID) (domain.User, error)
}

const (
	wsPingEvery    = 25 * time.Second // giữ kết nối qua proxy/NAT và phát hiện client chết
	wsWriteTimeout = 5 * time.Second
	wsReadLimit    = 512 // client không gửi dữ liệu nghiệp vụ, chỉ khung điều khiển
)

type wsHandler struct {
	hub      BoardHub
	projects ProjectService
	tokens   TokenVerifier
	users    UserStatusReader
	names    UserNameReader
	now      func() time.Time
	origins  []string
}

// wsOriginPatterns: chỉ chấp nhận origin của frontend (cùng giá trị CORS). Rỗng → thư viện chỉ cho cùng host.
func wsOriginPatterns(corsOrigin string) []string {
	if corsOrigin == "" {
		return nil
	}
	u, err := url.Parse(corsOrigin)
	if err != nil || u.Host == "" {
		return nil
	}
	return []string{u.Host}
}

// serve mở kênh realtime của bảng Kanban một dự án.
//
// Vì sao token đi qua query (?access_token=): WebSocket của trình duyệt không cho đặt header Authorization.
// Mọi kiểm tra (token, quyền xem dự án) làm TRƯỚC khi nâng cấp kết nối, để lỗi trả về là HTTP 401/404
// bình thường và người không thuộc dự án không bao giờ nhận được sự kiện của dự án đó.
func (h *wsHandler) serve(w http.ResponseWriter, r *http.Request) {
	actor, err := h.tokens.Verify(r.URL.Query().Get("access_token"), h.now())
	if err != nil {
		writeError(w, r, domain.ErrUnauthenticated)
		return
	}
	if actor, err = refreshPrincipal(r.Context(), h.users, actor); err != nil {
		writeError(w, r, err) // tài khoản bị khóa không mở được kênh realtime bằng token cũ; vai trò lấy từ CSDL
		return
	}
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	if _, err := h.projects.Get(r.Context(), actor, pid); err != nil {
		writeError(w, r, err) // không phải thành viên → 404 như API dự án (không lộ dự án tồn tại)
		return
	}

	name := h.viewerName(r.Context(), actor.UserID)

	c, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: h.origins})
	if err != nil {
		return // Accept đã tự trả lỗi HTTP (sai origin, không phải yêu cầu WebSocket…)
	}
	defer func() { _ = c.CloseNow() }() // đã đóng bình thường thì lỗi "already closed" là vô hại
	c.SetReadLimit(wsReadLimit)
	// Kênh chỉ chiều server → client. CloseRead đọc và bỏ khung từ client (xử lý ping/pong/close)
	// và hủy ctx khi client ngắt.
	ctx := c.CloseRead(r.Context())

	msgs, leave := h.hub.Join(pid, actor.UserID, name)
	defer leave()

	// #9: token chỉ được kiểm lúc bắt tay, nhưng kết nối có thể sống hàng giờ. Hẹn giờ đóng đúng lúc
	// access token hết hạn; client tự nối lại với token mới (refresh), nếu tài khoản đã bị khóa hay
	// bị gỡ khỏi dự án thì lần bắt tay mới sẽ bị từ chối.
	expired, stop := expiryTimer(actor.ExpiresAt, h.now())
	defer stop()

	if err := pump(ctx, c, msgs, expired); err != nil && !isNormalClose(err) {
		slog.DebugContext(r.Context(), "ws closed", "project_id", pid, "err", err)
	}
}

// viewerName: không đọc được tên thì trả rỗng, vì tên chỉ để hiển thị, không đáng để chặn kênh realtime.
func (h *wsHandler) viewerName(ctx context.Context, id uuid.UUID) string {
	if h.names == nil {
		return ""
	}
	u, err := h.names.GetByID(ctx, id)
	if err != nil {
		slog.WarnContext(ctx, "ws viewer name", "user_id", id, "err", err)
		return ""
	}
	return u.FullName
}

// expiryTimer trả kênh báo khi token hết hạn. exp zero (không rõ hạn) → kênh nil, không bao giờ báo.
func expiryTimer(exp, now time.Time) (<-chan time.Time, func()) {
	if exp.IsZero() {
		return nil, func() {}
	}
	t := time.NewTimer(exp.Sub(now)) // đã hết hạn (≤ 0) thì báo ngay
	return t.C, func() { t.Stop() }
}

// pump đẩy sự kiện xuống client và ping định kỳ cho tới khi client ngắt, token hết hạn,
// hoặc hub đóng kênh (client quá chậm, tài khoản bị khóa, bị gỡ khỏi dự án).
func pump(ctx context.Context, c *websocket.Conn, msgs <-chan []byte, expired <-chan time.Time) error {
	ping := time.NewTicker(wsPingEvery)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case msg, ok := <-msgs:
			if !ok {
				// Hub đóng kênh khi bộ đệm đầy hoặc khi người này mất quyền vào phòng. Client tự nối lại:
				// còn quyền thì tải lại bảng (không mất trạng thái), hết quyền thì bắt tay bị từ chối.
				return c.Close(websocket.StatusPolicyViolation, "kết nối bị máy chủ ngắt")
			}
			if err := write(ctx, c, msg); err != nil {
				return err
			}
		case <-expired:
			return c.Close(websocket.StatusPolicyViolation, "token hết hạn")
		case <-ping.C:
			pctx, cancel := context.WithTimeout(ctx, wsWriteTimeout)
			err := c.Ping(pctx)
			cancel()
			if err != nil {
				return err
			}
		}
	}
}

func write(ctx context.Context, c *websocket.Conn, msg []byte) error {
	ctx, cancel := context.WithTimeout(ctx, wsWriteTimeout)
	defer cancel()
	return c.Write(ctx, websocket.MessageText, msg)
}

func isNormalClose(err error) bool {
	if errors.Is(err, context.Canceled) {
		return true
	}
	s := websocket.CloseStatus(err)
	return s == websocket.StatusNormalClosure || s == websocket.StatusGoingAway
}
