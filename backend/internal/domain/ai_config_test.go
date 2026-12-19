package domain_test

import (
	"errors"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func TestValidateAIModel_CF12(t *testing.T) {
	tests := []struct {
		model string
		want  error
	}{
		{"gemini-3.8-flash", nil},
		{"gemini-3.6-flash", nil},
		{"gemini-3.5-flash-lite", nil},
		{"gemini-2.5-flash", domain.ErrInvalidAIModel},
		{"GEMINI-3.8-FLASH", domain.ErrInvalidAIModel},
		{" gemini-3.8-flash", domain.ErrInvalidAIModel},
		{"", domain.ErrInvalidAIModel},
	}
	for _, tt := range tests {
		t.Run(tt.model, func(t *testing.T) {
			if err := domain.ValidateAIModel(tt.model); !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
		})
	}
	if got := domain.DefaultAIModel(); got != "gemini-3.8-flash" {
		t.Errorf("DefaultAIModel = %q", got)
	}
}

// Giá trị biên của khoảng 5–29 giây.
func TestValidateAITimeoutSeconds_CF12(t *testing.T) {
	tests := []struct {
		seconds int
		want    error
	}{
		{-1, domain.ErrInvalidAITimeout},
		{0, domain.ErrInvalidAITimeout},
		{4, domain.ErrInvalidAITimeout},
		{5, nil},
		{6, nil},
		{28, nil},
		{29, nil},
		{30, domain.ErrInvalidAITimeout},
	}
	for _, tt := range tests {
		if err := domain.ValidateAITimeoutSeconds(tt.seconds); !errors.Is(err, tt.want) {
			t.Errorf("%ds: err = %v, want %v", tt.seconds, err, tt.want)
		}
	}
}
