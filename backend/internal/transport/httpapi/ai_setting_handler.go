package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/go-playground/validator/v10"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
)

// AISettingService là use case cấu hình Trợ lý AI (CF-12, UC16; cài đặt: setting.AIService).
// Quyền settings.manage (Admin, CEO) kiểm trong service.
type AISettingService interface {
	GetAI(ctx context.Context, actor authz.Principal) (setting.AISettings, error)
	UpdateAI(ctx context.Context, actor authz.Principal, enabled bool, model string, timeoutSeconds int) (setting.AISettings, error)
}

type aiSettingHandler struct {
	svc      AISettingService
	validate *validator.Validate
}

// aiSettingsRequest: Enabled là con trỏ để phân biệt "không gửi" với false — body thiếu trường này
// phải bị từ chối, không được âm thầm tắt AI. Mô hình và timeout do domain kiểm → 422.
type aiSettingsRequest struct {
	Enabled        *bool  `json:"enabled" validate:"required"`
	Model          string `json:"model"`
	TimeoutSeconds int    `json:"timeoutSeconds"`
}

// aiSettingsResponse không bao giờ chứa API key, chỉ báo đã cấu hình hay chưa.
type aiSettingsResponse struct {
	Enabled          bool      `json:"enabled"`
	Model            string    `json:"model"`
	TimeoutSeconds   int       `json:"timeoutSeconds"`
	Models           []string  `json:"models"`
	APIKeyConfigured bool      `json:"apiKeyConfigured"`
	UpdatedAt        time.Time `json:"updatedAt"`
}

// get: GET /settings/ai.
func (h *aiSettingHandler) get(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	s, err := h.svc.GetAI(r.Context(), actor)
	writeAISettings(w, r, s, err)
}

// update: PUT /settings/ai — có hiệu lực ngay ở lần gọi AI kế tiếp.
func (h *aiSettingHandler) update(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	var req aiSettingsRequest
	if err := decodeAndValidate(w, r, h.validate, &req); err != nil {
		writeError(w, r, err)
		return
	}
	s, err := h.svc.UpdateAI(r.Context(), actor, *req.Enabled, req.Model, req.TimeoutSeconds)
	writeAISettings(w, r, s, err)
}

func writeAISettings(w http.ResponseWriter, r *http.Request, s setting.AISettings, err error) {
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, aiSettingsResponse{
		Enabled:          s.Enabled,
		Model:            s.Model,
		TimeoutSeconds:   s.TimeoutSeconds,
		Models:           s.Models,
		APIKeyConfigured: s.APIKeyConfigured,
		UpdatedAt:        s.UpdatedAt,
	})
}
