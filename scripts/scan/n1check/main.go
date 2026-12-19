// n1check: quét tĩnh code Go (chỉ dùng thư viện chuẩn) tìm các mẫu làm chậm hiệu năng:
//   - N1     : gọi hàm nhận ctx (thường là DB/repo/HTTP) BÊN TRONG vòng for  → nghi N+1
//   - DEFER  : defer trong vòng for (tài nguyên chỉ giải phóng khi hàm kết thúc)
//   - NEST3  : vòng for lồng từ 3 tầng trở lên
//   - SEARCH : vòng for lồng 2 tầng mà vòng trong chỉ để dò tìm (O(n²), nên dùng map)
//
// Chạy:  go run scripts/scan/n1check/main.go backend      (in TSV ra stdout)
// Không sửa file nào. Bỏ qua *_test.go và code sinh tự động (sqlcgen, "Code generated").
package main

import (
	"bytes"
	"fmt"
	"go/ast"
	"go/parser"
	"go/printer"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type finding struct {
	pos   token.Position
	kind  string
	fn    string
	depth int
	what  string
}

var (
	fset     = token.NewFileSet()
	findings []finding
	root     string
)

func main() {
	root = "."
	if len(os.Args) > 1 {
		root = os.Args[1]
	}
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			n := d.Name()
			if n == "sqlcgen" || n == "vendor" || n == "testdata" || strings.HasPrefix(n, ".") && p != root {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(p, ".go") || strings.HasSuffix(p, "_test.go") {
			return nil
		}
		f, err := parser.ParseFile(fset, p, nil, parser.ParseComments)
		if err != nil {
			fmt.Fprintf(os.Stderr, "parse %s: %v\n", p, err)
			return nil
		}
		if ast.IsGenerated(f) {
			return nil
		}
		for _, decl := range f.Decls {
			fd, ok := decl.(*ast.FuncDecl)
			if !ok || fd.Body == nil {
				continue
			}
			name := fd.Name.Name
			if fd.Recv != nil && len(fd.Recv.List) > 0 {
				name = exprStr(fd.Recv.List[0].Type) + "." + name
			}
			walk(fd.Body, name, 0)
		}
		return nil
	})

	sort.Slice(findings, func(i, j int) bool {
		if findings[i].kind != findings[j].kind {
			return order(findings[i].kind) < order(findings[j].kind)
		}
		if findings[i].pos.Filename != findings[j].pos.Filename {
			return findings[i].pos.Filename < findings[j].pos.Filename
		}
		return findings[i].pos.Line < findings[j].pos.Line
	})
	fmt.Println("kind\tlocation\tfunc\tloop_depth\tdetail")
	for _, f := range findings {
		rel, _ := filepath.Rel(root, f.pos.Filename)
		fmt.Printf("%s\t%s:%d\t%s\t%d\t%s\n", f.kind, rel, f.pos.Line, f.fn, f.depth, f.what)
	}
}

func order(k string) int {
	switch k {
	case "N1":
		return 0
	case "DEFER":
		return 1
	case "NEST3":
		return 2
	}
	return 3
}

// walk duyệt cây cú pháp, depth = số vòng for đang bao quanh.
// Hàm ẩn danh (func literal) KHÔNG reset depth, vì thường được gọi ngay trong vòng lặp.
func walk(n ast.Node, fn string, depth int) {
	ast.Inspect(n, func(x ast.Node) bool {
		switch s := x.(type) {
		case *ast.ForStmt:
			enterLoop(s.Body, fn, depth, s.Pos())
			return false
		case *ast.RangeStmt:
			enterLoop(s.Body, fn, depth, s.Pos())
			return false
		case *ast.DeferStmt:
			if depth > 0 {
				add(s.Pos(), "DEFER", fn, depth, "defer "+short(exprStr(s.Call.Fun)))
			}
		case *ast.CallExpr:
			if depth > 0 && takesCtx(s) && !harmless(s) {
				add(s.Pos(), "N1", fn, depth, short(exprStr(s.Fun))+"(ctx, …)")
			}
		}
		return true
	})
}

func enterLoop(body *ast.BlockStmt, fn string, depth int, pos token.Pos) {
	d := depth + 1
	if d == 3 {
		add(pos, "NEST3", fn, d, "vòng for lồng 3 tầng")
	}
	if d == 2 && isSearchLoop(body) {
		add(pos, "SEARCH", fn, d, "vòng trong chỉ dò tìm/so khớp → cân nhắc map")
	}
	walk(body, fn, d)
}

// isSearchLoop: thân vòng chỉ gồm 1 lệnh if có so sánh == và bên trong có break/return/gán.
func isSearchLoop(b *ast.BlockStmt) bool {
	if b == nil || len(b.List) != 1 {
		return false
	}
	ifs, ok := b.List[0].(*ast.IfStmt)
	if !ok {
		return false
	}
	be, ok := ifs.Cond.(*ast.BinaryExpr)
	if !ok || be.Op != token.EQL {
		return false
	}
	return true
}

// takesCtx: lời gọi có đối số đầu là ctx (biến tên ctx/c/rctx hoặc r.Context()).
func takesCtx(c *ast.CallExpr) bool {
	if len(c.Args) == 0 {
		return false
	}
	switch a := c.Args[0].(type) {
	case *ast.Ident:
		return a.Name == "ctx" || a.Name == "rctx" || a.Name == "tctx"
	case *ast.CallExpr:
		if sel, ok := a.Fun.(*ast.SelectorExpr); ok && sel.Sel.Name == "Context" {
			return true
		}
	}
	return false
}

// harmless: gọi tới gói không làm I/O tốn kém (context, log) thì bỏ qua.
func harmless(c *ast.CallExpr) bool {
	sel, ok := c.Fun.(*ast.SelectorExpr)
	if !ok {
		return false
	}
	if id, ok := sel.X.(*ast.Ident); ok {
		switch id.Name {
		case "context", "slog", "log", "logger", "errors", "fmt", "trace", "otel":
			return true
		}
	}
	return false
}

func add(p token.Pos, kind, fn string, depth int, what string) {
	findings = append(findings, finding{fset.Position(p), kind, fn, depth, what})
}

func exprStr(e ast.Expr) string {
	var buf bytes.Buffer
	_ = printer.Fprint(&buf, fset, e)
	return buf.String()
}

func short(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) > 70 {
		return s[:67] + "..."
	}
	return s
}
