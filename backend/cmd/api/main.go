// Command api chạy WorkTrack HTTP API.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/auth"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/comment"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/kanban"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/label"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/notification"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/org"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/sprint"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/subtask"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/email"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/gemini"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/security"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/transport/httpapi"
)

const shutdownTimeout = 10 * time.Second

func main() {
	logger := slog.New(httpapi.ContextHandler{Handler: slog.NewJSONHandler(os.Stdout, nil)})
	slog.SetDefault(logger)

	if err := run(); err != nil {
		slog.Error("api stopped with error", "err", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := loadConfig()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := postgres.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	pingCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	if err := pool.Ping(pingCtx); err != nil {
		// Không dừng: /readyz sẽ báo trạng thái thật, container tự hồi khi DB lên.
		slog.Warn("database not reachable at startup", "err", err)
	}
	cancel()

	deps, err := buildDeps(cfg, pool)
	if err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           httpapi.NewRouter(deps),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      35 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		slog.Info("api listening", "addr", cfg.HTTPAddr, "env", cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return fmt.Errorf("listen: %w", err)
	case <-ctx.Done():
	}

	slog.Info("shutting down")
	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancelShutdown()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	slog.Info("shutdown complete")
	return nil
}

// buildDeps lắp adapter hạ tầng vào use case (composition root).
func buildDeps(cfg config, pool *pgxpool.Pool) (httpapi.Deps, error) {
	jwt, err := security.NewJWT([]byte(cfg.JWTSecret), cfg.AccessTTL)
	if err != nil {
		return httpapi.Deps{}, fmt.Errorf("jwt: %w", err)
	}
	mailer, err := email.NewSMTPMailer(email.Config{
		Host:     cfg.SMTPHost,
		Port:     cfg.SMTPPort,
		From:     cfg.SMTPFrom,
		Username: cfg.SMTPUsername,
		Password: cfg.SMTPPassword,
	})
	if err != nil {
		return httpapi.Deps{}, fmt.Errorf("mailer: %w", err)
	}

	assistant, err := newAssistant(cfg)
	if err != nil {
		return httpapi.Deps{}, fmt.Errorf("ai assistant: %w", err)
	}

	users := postgres.NewUserRepo(pool)
	now := time.Now
	// Hub trong bộ nhớ: đủ cho một tiến trình API (docs/decisions.md mục C, feature/kanban).
	hub := realtime.NewHub()
	projects := project.NewService(postgres.NewProjectRepo(pool), postgres.NewProjectTx(pool)).WithSessions(hub)
	settings := setting.NewService(postgres.NewSettingRepo(pool))
	// CF-12: env chỉ là giá trị ban đầu, ai.Service đọc lại cấu hình hiệu lực ở mỗi lần gọi.
	aiSettings := setting.NewAIService(postgres.NewAISettingRepo(pool), setting.AIDefaults{
		Model:            cfg.GeminiModel,
		TimeoutSeconds:   int(cfg.AITimeout / time.Second),
		APIKeyConfigured: cfg.GeminiAPIKey != "",
	})
	// CF-13: chu kỳ làm việc; báo cáo CF-10 đọc chu kỳ qua cùng service.
	sprints := sprint.NewService(postgres.NewSprintRepo(pool), postgres.NewSprintTx(pool), projects, now)
	tasks := task.NewService(postgres.NewTaskRepo(pool), postgres.NewTaskTx(pool), projects, settings, hub)
	return httpapi.Deps{
		DB:         pool,
		CORSOrigin: cfg.CORSOrigin,
		Auth:       auth.NewService(users, postgres.NewRefreshTokenRepo(pool), security.NewBcryptHasher(bcrypt.DefaultCost), jwt, now),
		Accounts:   account.NewService(users, postgres.NewUserTx(pool), mailer, hub, cfg.AppBaseURL, now, slog.Default()),
		Org:        org.NewService(postgres.NewOrgRepo(pool)),
		Projects:   projects,
		Tasks:      tasks,
		Kanban:     kanban.NewService(postgres.NewTaskRepo(pool), postgres.NewKanbanTx(pool), projects, hub),
		// CF-07
		Subtasks:      subtask.NewService(postgres.NewSubtaskRepo(pool), postgres.NewSubtaskTx(pool), projects),
		Comments:      comment.NewService(postgres.NewCommentRepo(pool), postgres.NewCommentTx(pool), projects),
		Notifications: notification.NewService(postgres.NewNotificationRepo(pool)),
		Hub:           hub,
		// CF-08
		TimeLogs: timelog.NewService(postgres.NewTimeLogRepo(pool), postgres.NewTimeLogTx(pool), projects, hub, time.Now),
		// CF-09: nghiệm thu dùng lại luật chuyển cột của kanban.Service.
		Reviews: kanban.NewReviewService(postgres.NewReviewRepo(pool), postgres.NewReviewTx(pool), projects, hub),
		// CF-10, CF-11: báo cáo chỉ đọc, không cần transaction.
		Reports: report.NewService(postgres.NewReportRepo(pool), projects, sprints, now),
		// CF-12: kết quả AI chỉ là bản xem trước, use case không ghi task.
		AI:         ai.NewService(assistant, postgres.NewAIRepo(pool), projects, tasks, aiSettings, now),
		AISettings: aiSettings,
		Sprints:    sprints,
		Labels:     label.NewService(postgres.NewLabelRepo(pool), postgres.NewLabelTx(pool), projects),
		Settings:   settings,
		// YCPCN-15: xem nhật ký thao tác theo dự án, chỉ đọc.
		Activity: activity.NewService(postgres.NewActivityReadRepo(pool)),
		Tokens:   jwt,
		// Khóa tài khoản có hiệu lực ngay: middleware kiểm lại status mỗi request.
		UserStatus: users,
		UserNames:  users,
		Now:        now,
	}, nil
}

// newAssistant chọn adapter Gemini thật khi có GEMINI_API_KEY, ngược lại dùng giả lập
// để demo và test chạy được mà không cần key (docs/decisions.md mục C, feature/ai).
func newAssistant(cfg config) (ai.Assistant, error) {
	if cfg.GeminiAPIKey == "" {
		slog.Warn("GEMINI_API_KEY trống: Trợ lý AI dùng adapter giả lập", "model", gemini.FakeModel)
		return gemini.Fake{}, nil
	}
	c, err := gemini.New(context.Background(), gemini.Config{APIKey: cfg.GeminiAPIKey, Model: cfg.GeminiModel})
	if err != nil {
		return nil, err
	}
	slog.Info("Trợ lý AI dùng Gemini", "model", cfg.GeminiModel)
	return c, nil
}
