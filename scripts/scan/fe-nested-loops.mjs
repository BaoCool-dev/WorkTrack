// fe-nested-loops: quét tĩnh code TS/TSX bằng TypeScript AST (lấy từ frontend/node_modules)
// tìm các mẫu O(n²) và lặp tốn kém:
//   SEARCH : .find/.filter/.some/.every/.includes/.indexOf/.findIndex nằm TRONG một vòng lặp
//            (for / .map / .forEach / .filter / .reduce ...) → thường nên dựng Map/Set trước
//   NEST3  : vòng lặp lồng từ 3 tầng
//   AWAIT  : await trong vòng for (gọi API tuần tự)
//   SORT   : .sort() trong vòng lặp
// Chạy:  node scripts/scan/fe-nested-loops.mjs frontend   (in TSV ra stdout). Không sửa file nào.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'

const feDir = resolve(process.argv[2] ?? 'frontend')
const require = createRequire(join(feDir, 'package.json'))
const ts = require('typescript')

const ITER = new Set(['map', 'forEach', 'filter', 'reduce', 'flatMap', 'some', 'every', 'find', 'findIndex'])
const SEARCH = new Set(['find', 'findIndex', 'filter', 'some', 'every', 'includes', 'indexOf'])
const out = []

function files(dir) {
  const res = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) res.push(...files(p))
    else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name) && !name.endsWith('.d.ts'))
      res.push(p)
  }
  return res
}

function methodName(call) {
  const e = call.expression
  return ts.isPropertyAccessExpression(e) ? e.name.text : null
}

function scan(file) {
  const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const rel = relative(feDir, file)
  const line = (n) => src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1
  const text = (n) => n.getText(src).replace(/\s+/g, ' ').slice(0, 80)
  const add = (n, kind, depth, detail) => out.push([kind, `${rel}:${line(n)}`, depth, detail])

  function visit(node, depth) {
    // vòng for/while thường
    if (
      ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node) ||
      ts.isWhileStatement(node) || ts.isDoStatement(node)
    ) {
      const d = depth + 1
      if (d === 3) add(node, 'NEST3', d, 'vòng lặp lồng 3 tầng')
      ts.forEachChild(node, (c) => visit(c, c === node.statement ? d : depth))
      return
    }
    if (ts.isAwaitExpression(node) && depth > 0 && !ts.isForOfStatement(node.parent)) {
      add(node, 'AWAIT', depth, text(node))
    }
    if (ts.isCallExpression(node)) {
      const m = methodName(node)
      if (m && depth > 0 && SEARCH.has(m)) add(node, 'SEARCH', depth, text(node))
      if (m === 'sort' && depth > 0) add(node, 'SORT', depth, text(node))
      if (m && ITER.has(m)) {
        const d = depth + 1
        if (d === 3) add(node, 'NEST3', d, `.${m}() lồng 3 tầng`)
        // phần đối tượng (arr trong arr.map) ở depth cũ; callback ở depth+1
        visit(node.expression, depth)
        for (const a of node.arguments) {
          visit(a, ts.isArrowFunction(a) || ts.isFunctionExpression(a) ? d : depth)
        }
        return
      }
    }
    ts.forEachChild(node, (c) => visit(c, depth))
  }
  visit(src, 0)
}

for (const f of files(join(feDir, 'src'))) scan(f)
const rank = { NEST3: 0, AWAIT: 1, SEARCH: 2, SORT: 3 }
out.sort((a, b) => rank[a[0]] - rank[b[0]] || b[2] - a[2] || a[1].localeCompare(b[1]))
console.log('kind\tlocation\tloop_depth\tdetail')
for (const r of out) console.log(r.join('\t'))
