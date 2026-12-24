package realtime

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func recv(t *testing.T, ch <-chan []byte) wireEvent {
	t.Helper()
	select {
	case b, ok := <-ch:
		if !ok {
			t.Fatal("channel closed")
		}
		var w wireEvent
		if err := json.Unmarshal(b, &w); err != nil {
			t.Fatal(err)
		}
		return w
	default:
		t.Fatal("no message")
	}
	return wireEvent{}
}

func TestHub_PublishOnlyToSameProject(t *testing.T) {
	h := NewHub()
	p1, p2, u1, u2 := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	a, leaveA := h.Join(p1, u1, "")
	defer leaveA()
	b, leaveB := h.Join(p2, u2, "")
	defer leaveB()
	recv(t, a) // presence của chính mình
	recv(t, b)

	task := uuid.New()
	h.Publish(context.Background(), domain.BoardEvent{Type: domain.EventTaskMoved, ProjectID: p1, TaskID: task, Position: 0, Version: 3})
	got := recv(t, a)
	if got.Type != domain.EventTaskMoved || *got.TaskID != task || got.Position == nil || *got.Position != 0 || *got.Version != 3 {
		t.Fatalf("bad event %+v", got)
	}
	select {
	case m := <-b:
		t.Fatalf("project 2 must not receive project 1 events: %s", m)
	default:
	}
}

func TestHub_PresenceJoinLeave(t *testing.T) {
	h := NewHub()
	p, u1, u2 := uuid.New(), uuid.New(), uuid.New()
	a, leaveA := h.Join(p, u1, "")
	recv(t, a)
	_, leaveB := h.Join(p, u2, "")
	if got := recv(t, a); got.Type != domain.EventPresence || len(got.UserIDs) != 2 {
		t.Fatalf("want 2 online, got %+v", got)
	}
	_, leaveB2 := h.Join(p, u2, "") // tab thứ hai của cùng người → vẫn 2 người
	if got := recv(t, a); len(got.UserIDs) != 2 {
		t.Fatalf("same user twice should count once, got %+v", got.UserIDs)
	}
	leaveB()
	leaveB() // gọi lại an toàn
	recv(t, a)
	leaveB2()
	if got := recv(t, a); len(got.UserIDs) != 1 || got.UserIDs[0] != u1 {
		t.Fatalf("want only u1, got %+v", got.UserIDs)
	}
	leaveA()
	if len(h.rooms) != 0 {
		t.Fatal("empty room should be removed")
	}
}

func TestHub_SlowSubscriberIsDropped(t *testing.T) {
	h := NewHub()
	p := uuid.New()
	slow, leave := h.Join(p, uuid.New(), "")
	defer leave()
	for range SendBuffer + 1 {
		h.Publish(context.Background(), domain.BoardEvent{Type: domain.EventTaskUpdated, ProjectID: p, TaskID: uuid.New()})
	}
	n := 0
	for range slow {
		n++
	}
	if n != SendBuffer {
		t.Fatalf("want %d buffered then closed, got %d", SendBuffer, n)
	}
}

// CF-01: DisconnectUser đóng mọi kết nối (ở mọi phòng) của người bị khóa; người khác vẫn mở
// và nhận presence cập nhật.
func TestHub_DisconnectUser_ClosesOnlyThatUser_CF01(t *testing.T) {
	h := NewHub()
	p1, p2, locked, other := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	a1, leaveA1 := h.Join(p1, locked, "")
	defer leaveA1()
	a2, leaveA2 := h.Join(p2, locked, "")
	defer leaveA2()
	o, leaveO := h.Join(p1, other, "")
	defer leaveO()
	drain(a1)
	drain(a2)
	drain(o)

	if n := h.DisconnectUser(locked); n != 2 {
		t.Fatalf("DisconnectUser = %d, muốn 2", n)
	}
	for i, ch := range []<-chan []byte{a1, a2} {
		if _, ok := <-ch; ok {
			t.Errorf("kênh %d của người bị khóa chưa đóng", i)
		}
	}
	if got := recv(t, o); got.Type != domain.EventPresence || len(got.UserIDs) != 1 {
		t.Errorf("người khác nhận %+v, muốn presence chỉ còn 1 người", got)
	}
	if h.DisconnectUser(locked) != 0 {
		t.Error("gọi lại phải không ngắt thêm gì")
	}
}

func drain(ch <-chan []byte) {
	for {
		select {
		case <-ch:
		default:
			return
		}
	}
}

// #9: DisconnectMember chỉ đóng kết nối của người bị gỡ trong phòng dự án đó; phòng dự án khác
// của cùng người và kết nối của người khác vẫn mở.
func TestHub_DisconnectMember_OnlyThatProject_CF04(t *testing.T) {
	h := NewHub()
	p1, p2, removed, other := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	a1, leaveA1 := h.Join(p1, removed, "")
	defer leaveA1()
	a2, leaveA2 := h.Join(p2, removed, "")
	defer leaveA2()
	o, leaveO := h.Join(p1, other, "")
	defer leaveO()
	drain(a1)
	drain(a2)
	drain(o)

	if n := h.DisconnectMember(p1, removed); n != 1 {
		t.Fatalf("DisconnectMember = %d, muốn 1", n)
	}
	if _, ok := <-a1; ok {
		t.Error("kênh dự án bị gỡ chưa đóng")
	}
	select {
	case _, ok := <-a2:
		if !ok {
			t.Error("kênh ở dự án khác không được đóng")
		}
	default:
	}
	if got := recv(t, o); got.Type != domain.EventPresence || len(got.UserIDs) != 1 {
		t.Errorf("người khác nhận %+v, muốn presence chỉ còn 1 người", got)
	}
	if h.DisconnectMember(p1, removed) != 0 {
		t.Error("gọi lại phải không ngắt thêm gì")
	}
}

// L1 (24/12/2026): presence kèm họ tên để bảng hiện đúng người không thuộc dự án, vd. CEO.
func TestHub_PresenceCarriesNames(t *testing.T) {
	h := NewHub()
	p, ceo, noName := uuid.New(), uuid.New(), uuid.New()
	a, leaveA := h.Join(p, ceo, "Phạm Quốc Hùng")
	defer leaveA()
	recv(t, a)
	_, leaveB := h.Join(p, noName, "")
	defer leaveB()
	got := recv(t, a)
	if len(got.UserIDs) != 2 {
		t.Fatalf("want 2 online, got %+v", got.UserIDs)
	}
	if len(got.Users) != 1 || got.Users[0].ID != ceo || got.Users[0].Name != "Phạm Quốc Hùng" {
		t.Fatalf("want only the known name, got %+v", got.Users)
	}
}
