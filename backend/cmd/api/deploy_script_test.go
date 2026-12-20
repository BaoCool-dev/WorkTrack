package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Các test này chạy deploy/deploy.sh thật trong thư mục tạm, với docker/curl/git giả chỉ ghi lại lời gọi.
// deploy/ nằm ngoài module Go nên go test không biết khi nó đổi: sửa deploy/ rồi chạy tay thì thêm -count=1.

const (
	deployScriptPath   = "../../../deploy/deploy.sh"
	deployWorkflowPath = "../../../.github/workflows/deploy.yml"
)

type deployEnv struct {
	dir, bin, calls string
}

// newDeployEnv dựng thư mục deploy/ giả. pgDump là thân lệnh sh chạy khi script gọi pg_dump.
func newDeployEnv(t *testing.T, geminiKey, geminiModel, pgDump string) deployEnv {
	t.Helper()
	dir := t.TempDir()
	e := deployEnv{dir: dir, bin: filepath.Join(dir, "bin"), calls: filepath.Join(dir, "calls.txt")}
	if err := os.Mkdir(e.bin, 0o750); err != nil {
		t.Fatal(err)
	}
	src, err := os.ReadFile(deployScriptPath)
	if err != nil {
		t.Fatal(err)
	}
	env := "DOMAIN=x.test\nPOSTGRES_USER=u\nPOSTGRES_PASSWORD=p\nPOSTGRES_DB=d\nJWT_SECRET=" + strings.Repeat("k", 32) +
		"\nGEMINI_API_KEY=" + geminiKey + "\nGEMINI_MODEL=" + geminiModel + "\n"
	docker := "#!/bin/sh\necho \"$@\" >> '" + e.calls + "'\ncase \"$*\" in *pg_dump*) " + pgDump + " ;; esac\n"
	for path, f := range map[string]struct {
		body string
		mode os.FileMode
	}{
		"deploy.sh":  {string(src), 0o755},
		".env":       {env, 0o600},
		"bin/docker": {docker, 0o755},
		"bin/curl":   {"#!/bin/sh\nexit 0\n", 0o755},
		"bin/git":    {"#!/bin/sh\necho abc1234\n", 0o755},
	} {
		if err := os.WriteFile(filepath.Join(dir, path), []byte(f.body), f.mode); err != nil {
			t.Fatal(err)
		}
	}
	return e
}

// run chạy deploy.sh và trả về output, các lời gọi docker, lỗi thoát.
func (e deployEnv) run(t *testing.T, args ...string) (out, calls string, err error) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), "bash", append([]string{filepath.Join(e.dir, "deploy.sh")}, args...)...) //nolint:gosec // đường dẫn và tham số do test đặt
	cmd.Env = []string{"PATH=" + e.bin + ":/usr/bin:/bin", "HOME=" + e.dir}
	b, err := cmd.CombinedOutput()
	c, readErr := os.ReadFile(e.calls)
	if readErr != nil && !os.IsNotExist(readErr) {
		t.Fatal(readErr)
	}
	return string(b), string(c), err
}

// VANHANH-1: cấu hình Gemini mà loadConfig từ chối thì "up" phải dừng trước khi gọi docker lần nào.
func TestDeployScript_UpStopsOnInvalidGeminiConfig(t *testing.T) {
	first, second := domain.AIModels[0], domain.AIModels[1]
	tests := []struct {
		name, key, model, wantOut string
	}{
		{"missing key", "", "", "GEMINI_API_KEY"},
		{"missing key with valid model", "", first, "GEMINI_API_KEY"},
		{"unknown model", "test-key", "gemini-2.5-flash", "GEMINI_MODEL"},
		{"partial model name", "test-key", "gemini-3.8", "GEMINI_MODEL"},
		{"two models", "test-key", "'" + first + " " + second + "'", "GEMINI_MODEL"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			setValidEnv(t)
			t.Setenv("APP_ENV", "production")
			t.Setenv("GEMINI_API_KEY", tt.key)
			t.Setenv("GEMINI_MODEL", strings.Trim(tt.model, "'"))
			if _, err := loadConfig(); err == nil {
				t.Fatal("loadConfig accepts this config, so the case proves nothing")
			}

			out, calls, err := newDeployEnv(t, tt.key, tt.model, ":").run(t, "up")
			if err == nil {
				t.Error("deploy.sh up succeeded, want non-zero exit")
			}
			if calls != "" {
				t.Errorf("docker was called before the config check:\n%s", calls)
			}
			if !strings.Contains(out, tt.wantOut) {
				t.Errorf("output does not mention %s:\n%s", tt.wantOut, out)
			}
			if tt.key != "" && strings.Contains(out, tt.key) {
				t.Errorf("output leaks the API key:\n%s", out)
			}
		})
	}
}

// Danh sách mô hình nằm ở hai nơi (domain và deploy.sh): test này giữ chúng khớp nhau.
func TestDeployScript_ModelListMatchesDomain(t *testing.T) {
	src, err := os.ReadFile(deployScriptPath)
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`(?m)^GEMINI_MODELS="([^"]*)"`).FindSubmatch(src)
	if m == nil {
		t.Fatal(`deploy.sh has no GEMINI_MODELS="..." line`)
	}
	if got := strings.Fields(string(m[1])); !slices.Equal(got, domain.AIModels) {
		t.Errorf("GEMINI_MODELS = %v, want domain.AIModels %v", got, domain.AIModels)
	}
}

func TestDeployScript_ValidConfigStillDeploys(t *testing.T) {
	for _, model := range append([]string{""}, domain.AIModels...) {
		t.Run("up model="+model, func(t *testing.T) {
			out, calls, err := newDeployEnv(t, "test-key", model, ":").run(t, "up")
			if err != nil {
				t.Fatalf("deploy.sh up: %v\n%s", err, out)
			}
			last := -1
			for _, step := range []string{"build api web migrate", "run --rm migrate", "up -d api web caddy"} {
				i := strings.Index(calls, step)
				if i <= last {
					t.Fatalf("step %q missing or out of order in:\n%s", step, calls)
				}
				last = i
			}
		})
	}

	// Các lệnh cứu hộ phải chạy được cả khi cấu hình Gemini đang hỏng.
	for name, tt := range map[string]struct {
		args []string
		want string
	}{
		"rollback": {[]string{"rollback", "abc1234"}, "up -d --no-build api web"},
		"backup":   {[]string{"backup"}, "pg_dump"},
		"logs":     {[]string{"logs", "api"}, "logs --tail=200 -f api"},
		"psql":     {[]string{"psql"}, "exec postgres psql"},
		"admin":    {[]string{"admin", "a@x.test", "Tên"}, "email=a@x.test"},
	} {
		t.Run(name+" without gemini config", func(t *testing.T) {
			out, calls, err := newDeployEnv(t, "", "gemini-2.5-flash", "echo dump").run(t, tt.args...)
			if err != nil {
				t.Fatalf("deploy.sh %v: %v\n%s", tt.args, err, out)
			}
			if !strings.Contains(calls, tt.want) {
				t.Errorf("docker calls do not contain %q:\n%s", tt.want, calls)
			}
		})
	}
}

// VANHANH-3: sao lưu hỏng thì báo lỗi, không để lại file dở và không đụng bản cũ; workflow phải dừng theo.
func TestDeployScript_BackupFailure(t *testing.T) {
	listBackups := func(t *testing.T, e deployEnv) []string {
		t.Helper()
		entries, err := os.ReadDir(filepath.Join(e.dir, "backups"))
		if err != nil {
			t.Fatal(err)
		}
		var names []string
		for _, f := range entries {
			names = append(names, f.Name())
		}
		return names
	}

	t.Run("failed dump leaves no file", func(t *testing.T) {
		e := newDeployEnv(t, "", "", "echo partial; exit 1")
		const old = "worktrack-20260101-0000.dump"
		if err := os.Mkdir(filepath.Join(e.dir, "backups"), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(e.dir, "backups", old), []byte("old"), 0o600); err != nil {
			t.Fatal(err)
		}
		out, _, err := e.run(t, "backup")
		if err == nil {
			t.Error("deploy.sh backup succeeded, want non-zero exit")
		}
		if !strings.Contains(out, "✗") || strings.Contains(out, "✓") {
			t.Errorf("output must report the failure:\n%s", out)
		}
		if got := listBackups(t, e); !slices.Equal(got, []string{old}) {
			t.Errorf("backups = %v, want only %s", got, old)
		}
	})

	t.Run("successful dump is kept", func(t *testing.T) {
		e := newDeployEnv(t, "", "", "echo full")
		if out, _, err := e.run(t, "backup"); err != nil {
			t.Fatalf("deploy.sh backup: %v\n%s", err, out)
		}
		got := listBackups(t, e)
		if len(got) != 1 || !strings.HasSuffix(got[0], ".dump") {
			t.Fatalf("backups = %v, want exactly one .dump file", got)
		}
		b, err := os.ReadFile(filepath.Join(e.dir, "backups", got[0]))
		if err != nil {
			t.Fatal(err)
		}
		if string(b) != "full\n" {
			t.Errorf("dump content = %q, want %q", b, "full\n")
		}
	})

	t.Run("workflow stops before migrating", func(t *testing.T) {
		src, err := os.ReadFile(deployWorkflowPath)
		if err != nil {
			t.Fatal(err)
		}
		if !regexp.MustCompile(`(?m)^\s*set -e\s*$`).Match(src) {
			t.Error("deploy.yml script must run with set -e")
		}
		if !regexp.MustCompile(`(?m)^\s*\./deploy/deploy\.sh backup\s*$`).Match(src) {
			t.Error("deploy.yml must run the backup without ignoring its failure")
		}
	})
}
