package main

import (
	"strings"
	"testing"
	"time"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func setValidEnv(t *testing.T) {
	t.Helper()
	t.Setenv("DATABASE_URL", "postgres://u:p@localhost:5432/db")
	t.Setenv("JWT_SECRET", strings.Repeat("k", 32))
	t.Setenv("HTTP_ADDR", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("SMTP_PORT", "")
	t.Setenv("ACCESS_TOKEN_TTL", "")
	t.Setenv("GEMINI_API_KEY", "")
	t.Setenv("GEMINI_MODEL", "")
	t.Setenv("AI_TIMEOUT", "")
}

func TestLoadConfig_MissingDatabaseURL_ReturnsError(t *testing.T) {
	setValidEnv(t)
	t.Setenv("DATABASE_URL", "")

	if _, err := loadConfig(); err == nil {
		t.Fatal("want error when DATABASE_URL is empty")
	}
}

func TestLoadConfig_Defaults(t *testing.T) {
	setValidEnv(t)

	c, err := loadConfig()
	if err != nil {
		t.Fatalf("loadConfig: %v", err)
	}
	if c.HTTPAddr != ":8080" || c.AppEnv != "development" || c.SMTPPort != 1025 || c.AccessTTL != 15*time.Minute {
		t.Errorf("defaults = HTTPAddr %q AppEnv %q SMTPPort %d AccessTTL %v", c.HTTPAddr, c.AppEnv, c.SMTPPort, c.AccessTTL)
	}
	// CF-12: không có key → dùng adapter giả lập; timeout mặc định 15s.
	if c.GeminiAPIKey != "" || c.GeminiModel != defaultGeminiModel || c.AITimeout != 15*time.Second {
		t.Errorf("AI defaults = model %q timeout %v keySet %v", c.GeminiModel, c.AITimeout, c.GeminiAPIKey != "")
	}
}

func TestLoadConfig_AIValid_CF12(t *testing.T) {
	if defaultGeminiModel != domain.DefaultAIModel() {
		t.Errorf("defaultGeminiModel = %q, want %q", defaultGeminiModel, domain.DefaultAIModel())
	}
	tests := []struct {
		model, timeout string
		want           time.Duration
	}{
		{"gemini-3.6-flash", "5s", 5 * time.Second},
		{"gemini-3.5-flash-lite", "29s", 29 * time.Second},
	}
	for _, tt := range tests {
		t.Run(tt.model+"/"+tt.timeout, func(t *testing.T) {
			setValidEnv(t)
			t.Setenv("GEMINI_MODEL", tt.model)
			t.Setenv("AI_TIMEOUT", tt.timeout)
			c, err := loadConfig()
			if err != nil {
				t.Fatalf("loadConfig: %v", err)
			}
			if c.GeminiModel != tt.model || c.AITimeout != tt.want {
				t.Errorf("model %q timeout %v", c.GeminiModel, c.AITimeout)
			}
		})
	}
}

func TestLoadConfig_Invalid_ReturnsError_CF01(t *testing.T) {
	tests := []struct {
		name, key, value string
	}{
		{"thiếu JWT_SECRET", "JWT_SECRET", ""},
		{"JWT_SECRET quá ngắn", "JWT_SECRET", "short"},
		{"SMTP_PORT không phải số", "SMTP_PORT", "abc"},
		{"ACCESS_TOKEN_TTL âm", "ACCESS_TOKEN_TTL", "-5m"},
		{"AI_TIMEOUT âm", "AI_TIMEOUT", "-1s"},
		{"AI_TIMEOUT không phải thời lượng", "AI_TIMEOUT", "abc"},
		{"AI_TIMEOUT không nhỏ hơn 30s", "AI_TIMEOUT", "30s"},
		{"AI_TIMEOUT dưới 5s", "AI_TIMEOUT", "4s"},
		{"AI_TIMEOUT không tròn giây", "AI_TIMEOUT", "5500ms"},
		{"GEMINI_MODEL ngoài danh sách", "GEMINI_MODEL", "gemini-2.5-flash"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			setValidEnv(t)
			t.Setenv(tt.key, tt.value)
			_, err := loadConfig()
			if err == nil {
				t.Fatal("want error")
			}
			if strings.Contains(err.Error(), strings.Repeat("k", 32)) {
				t.Error("thông báo lỗi lộ secret")
			}
		})
	}
}

// #23: production không được rơi về adapter AI giả lập.
func TestLoadConfig_ProductionRequiresGeminiKey_CF12(t *testing.T) {
	setValidEnv(t)
	t.Setenv("APP_ENV", "production")
	_, err := loadConfig()
	if err == nil || !strings.Contains(err.Error(), "GEMINI_API_KEY is required when APP_ENV=production") {
		t.Fatalf("production thiếu GEMINI_API_KEY: err = %v", err)
	}

	t.Setenv("GEMINI_API_KEY", "test-key")
	if _, err := loadConfig(); err != nil {
		t.Fatalf("production có key: %v", err)
	}

	// Môi trường dev vẫn chạy không cần key (dùng adapter giả lập).
	t.Setenv("APP_ENV", "development")
	t.Setenv("GEMINI_API_KEY", "")
	if _, err := loadConfig(); err != nil {
		t.Fatalf("development không key: %v", err)
	}
}
