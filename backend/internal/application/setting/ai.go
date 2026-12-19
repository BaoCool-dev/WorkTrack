package setting

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// AIRecord là cấu hình Trợ lý AI lưu trong CSDL (CF-12).
// Model rỗng / TimeoutSeconds bằng 0 = chưa ai lưu, dùng giá trị ban đầu từ biến môi trường.
type AIRecord struct {
	Enabled        bool
	Model          string
	TimeoutSeconds int
	UpdatedAt      time.Time
}

// AIStore là port đọc/ghi cấu hình Trợ lý AI.
type AIStore interface {
	GetAI(ctx context.Context) (AIRecord, error)
	SetAI(ctx context.Context, enabled bool, model string, timeoutSeconds int, by uuid.UUID) error
}

// AIDefaults là giá trị ban đầu lấy từ biến môi trường lúc khởi động.
type AIDefaults struct {
	Model          string
	TimeoutSeconds int
	// APIKeyConfigured chỉ cho biết CÓ key hay không; bản thân key không bao giờ vào tầng này.
	APIKeyConfigured bool
}

// AISettings là cấu hình hiệu lực trả cho màn hình cấu hình.
type AISettings struct {
	Enabled          bool
	Model            string
	TimeoutSeconds   int
	Models           []string
	APIKeyConfigured bool
	UpdatedAt        time.Time
}

// AIService là use case cấu hình Trợ lý AI. Tách khỏi Service (hệ số Story Point) vì cần bảng
// và giá trị mặc định riêng, trong khi Service được dùng ở nhiều nơi không liên quan tới AI.
type AIService struct {
	store    AIStore
	defaults AIDefaults
}

var _ ai.ConfigReader = (*AIService)(nil)

// NewAIService tạo AIService.
func NewAIService(store AIStore, defaults AIDefaults) *AIService {
	return &AIService{store: store, defaults: defaults}
}

// effective đọc CSDL và điền giá trị ban đầu vào chỗ chưa lưu.
func (s *AIService) effective(ctx context.Context) (AIRecord, error) {
	rec, err := s.store.GetAI(ctx)
	if err != nil {
		return AIRecord{}, fmt.Errorf("get ai setting: %w", err)
	}
	if rec.Model == "" {
		rec.Model = s.defaults.Model
	}
	if rec.TimeoutSeconds == 0 {
		rec.TimeoutSeconds = s.defaults.TimeoutSeconds
	}
	return rec, nil
}

// AIConfig trả cấu hình hiệu lực cho ai.Service. Dùng NỘI BỘ: không kiểm quyền, không có endpoint gọi thẳng.
func (s *AIService) AIConfig(ctx context.Context) (ai.Config, error) {
	rec, err := s.effective(ctx)
	if err != nil {
		return ai.Config{}, err
	}
	return ai.Config{Enabled: rec.Enabled, Model: rec.Model, Timeout: time.Duration(rec.TimeoutSeconds) * time.Second}, nil
}

// GetAI trả cấu hình hiệu lực. Chỉ Admin và CEO.
func (s *AIService) GetAI(ctx context.Context, actor authz.Principal) (AISettings, error) {
	if err := authz.Require(actor, authz.ManageSettings); err != nil {
		return AISettings{}, err
	}
	rec, err := s.effective(ctx)
	if err != nil {
		return AISettings{}, err
	}
	return AISettings{
		Enabled: rec.Enabled, Model: rec.Model, TimeoutSeconds: rec.TimeoutSeconds,
		Models: slices.Clone(domain.AIModels), APIKeyConfigured: s.defaults.APIKeyConfigured, UpdatedAt: rec.UpdatedAt,
	}, nil
}

// UpdateAI lưu cấu hình; có hiệu lực từ lần gọi AI kế tiếp. Chỉ Admin và CEO.
func (s *AIService) UpdateAI(ctx context.Context, actor authz.Principal, enabled bool, model string, timeoutSeconds int) (AISettings, error) {
	if err := authz.Require(actor, authz.ManageSettings); err != nil {
		return AISettings{}, err
	}
	if err := domain.ValidateAIModel(model); err != nil {
		return AISettings{}, err
	}
	if err := domain.ValidateAITimeoutSeconds(timeoutSeconds); err != nil {
		return AISettings{}, err
	}
	if err := s.store.SetAI(ctx, enabled, model, timeoutSeconds, actor.UserID); err != nil {
		return AISettings{}, fmt.Errorf("set ai setting: %w", err)
	}
	return s.GetAI(ctx, actor)
}
