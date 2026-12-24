#!/usr/bin/env node
// KPI-04 (CF-12): tỷ lệ AI phân rã trả kết quả hợp lệ dưới 10 giây, có tính lần gọi lại khi Gemini báo 503.
//
// Hai bước tách riêng để bước đọc log chạy lại được mà không phải gọi Gemini thêm lần nào:
//   do   gọi POST /projects/{id}/ai/decompose cho từng yêu cầu, lưu file sau MỖI lượt.
//        Script không tự gọi lại lượt lỗi. File kết quả đã tồn tại thì dừng, không ghi đè.
//   gop  đọc log JSON của API, ghép theo request_id để biết lượt nào gặp 503 và có gọi lại không.
//
// Biến môi trường (mật khẩu KHÔNG ghi vào repo):
//   KPI_MANAGER_PASSWORD, KPI_ADMIN_PASSWORD  bắt buộc ở bước do
//   KPI_API       mặc định http://localhost:8080
//   KPI_PROJECT   mặc định "Cổng thông tin nội bộ" (dự án mẫu của seed)
//   KPI_COMMIT    mã commit của API đang đo, bắt buộc ở bước do
//   KPI_YEU_CAU   file danh sách yêu cầu, bắt buộc ở bước do
//   KPI_OUT       file kết quả JSON, bắt buộc
//   KPI_LOG       file log JSON của API, bắt buộc ở bước gop
//   KPI_GIAN_MS   khoảng cách giữa hai lượt, mặc định 12500 (giới hạn: hồi 1 lượt mỗi 12 giây)
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const API = (process.env.KPI_API ?? 'http://localhost:8080').replace(/\/$/, '')
const PROJECT = process.env.KPI_PROJECT ?? 'Cổng thông tin nội bộ'
const MODEL = 'gemini-3.5-flash-lite'
const TIMEOUT_GIAY = 10
const GIAN_MS = Number(process.env.KPI_GIAN_MS ?? 12500)

function need(name) {
  const v = process.env[name]
  if (!v) throw new Error(`Thiếu biến môi trường ${name}`)
  return v
}

const gioVN = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
const luu = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
const requestId = (stt) => `kpi4-luot-${stt}`

async function call(method, path, token, body, headers = {}) {
  const res = await fetch(`${API}/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { http: res.status, data: await res.json().catch(() => null) }
}

async function ok(...args) {
  const r = await call(...args)
  if (r.http >= 400) throw new Error(`${args[0]} ${args[1]} → ${r.http}`)
  return r.data
}

const login = async (role, password) =>
  (await ok('POST', '/auth/login', null, { email: `${role}@worktrack.local`, password })).accessToken

async function buocDo() {
  const out = need('KPI_OUT')
  if (existsSync(out)) throw new Error(`${out} đã tồn tại, không ghi đè`)
  const raw = readFileSync(need('KPI_YEU_CAU'))
  const yeuCau = JSON.parse(raw)
  const commit = need('KPI_COMMIT')

  const admin = await login('admin', need('KPI_ADMIN_PASSWORD'))
  const cfg = await ok('GET', '/settings/ai', admin)
  if (!cfg.enabled || !cfg.apiKeyConfigured || cfg.model !== MODEL || cfg.timeoutSeconds !== TIMEOUT_GIAY) {
    throw new Error(`Cấu hình AI chưa đúng: ${JSON.stringify(cfg)}`)
  }
  const manager = await login('manager', need('KPI_MANAGER_PASSWORD'))
  const ds = await ok('GET', '/projects', manager)
  const project = (ds.items ?? ds).find((p) => p.name === PROJECT)
  if (!project) throw new Error(`Không thấy dự án "${PROJECT}"`)

  const kq = {
    commit,
    model: cfg.model,
    timeoutGiay: cfg.timeoutSeconds,
    cachNhauMs: GIAN_MS,
    yeuCauSha256: createHash('sha256').update(raw).digest('hex'),
    batDauVN: gioVN(),
    ketThucVN: null,
    luot: [],
  }
  const t0 = performance.now()
  for (const [i, y] of yeuCau.entries()) {
    await sleep(Math.max(0, i * GIAN_MS - (performance.now() - t0)))
    const goiLucVN = gioVN()
    const start = performance.now()
    let r
    try {
      r = await call('POST', `/projects/${project.id}/ai/decompose`, manager,
        { requirement: y.requirement }, { 'X-Request-Id': requestId(y.stt) })
    } catch (e) {
      r = { http: 0, data: { error: { code: `LOI_KET_NOI ${e.cause?.code ?? e.name}` } } }
    }
    const ms = Math.round(performance.now() - start)
    const soViec = r.data?.items?.length ?? 0
    const thanhCong = r.http === 200 && soViec > 0
    kq.luot.push({
      stt: y.stt, goiLucVN, ms, http: r.http, maLoi: r.data?.error?.code ?? null, soViec,
      thanhCong, dat: thanhCong && ms < TIMEOUT_GIAY * 1000,
    })
    luu(out, kq)
    console.log(`${y.stt}/${yeuCau.length}  ${ms} ms  HTTP ${r.http}  ${soViec} việc`)
  }
  kq.ketThucVN = gioVN()
  luu(out, kq)
}

function p95(xs) {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? s[Math.ceil(0.95 * s.length) - 1] : null
}

function buocGop() {
  const out = need('KPI_OUT')
  const kq = JSON.parse(readFileSync(out))
  const log = new Map()
  for (const line of readFileSync(need('KPI_LOG'), 'utf8').split('\n')) {
    let e
    try {
      e = JSON.parse(line)
    } catch {
      continue
    }
    if (e.request_id) log.set(e.request_id, [...(log.get(e.request_id) ?? []), e])
  }
  for (const l of kq.luot) {
    const es = log.get(requestId(l.stt)) ?? []
    if (!es.some((e) => e.msg === 'http request')) throw new Error(`Log thiếu lượt ${l.stt}`)
    const loi503 = es.filter((e) => e.msg === 'gemini 503')
    const loiGoi = es.findIndex((e) => e.msg === 'ai call failed')
    const dau503 = es.findIndex((e) => e.msg === 'gemini 503')
    // Lần gọi Gemini ĐẦU TIÊN của lượt bị 503 (không tính 503 xuất hiện sau khi đã thử lại vì sai định dạng).
    l.lanDau503 = dau503 >= 0 && (loiGoi < 0 || dau503 < loiGoi)
    l.goiLai = loi503.map((e) => ({ coGoiLai: e.retried, choMs: e.wait_ms ?? null, ketQua: e.result ?? e.reason }))
    l.loiGhiLog = es.filter((e) => e.msg === 'ai call failed').map((e) => e.code)
  }
  const n = kq.luot.length
  const dem = (f) => kq.luot.filter(f).length
  const tyLe = (x) => `${x}/${n} = ${((100 * x) / n).toFixed(1)}%`
  kq.tongHop = {
    datCoGoiLai: tyLe(dem((l) => l.dat)),
    datNeuKhongGoiLai: tyLe(dem((l) => l.dat && l.goiLai.length === 0)),
    luotLanDau503: dem((l) => l.lanDau503),
    luotCoGap503: dem((l) => l.goiLai.length > 0),
    luotCoGoiLai: dem((l) => l.goiLai.some((g) => g.coGoiLai)),
    luotGoiLaiThanhCong: dem((l) => l.dat && l.goiLai.some((g) => g.coGoiLai)),
    p95MsMoiLuot: p95(kq.luot.map((l) => l.ms)),
    p95MsLuotThanhCong: p95(kq.luot.filter((l) => l.thanhCong).map((l) => l.ms)),
    lonNhatMs: Math.max(...kq.luot.map((l) => l.ms)),
  }
  luu(out, kq)
  console.log(kq.tongHop)
}

const buoc = { do: buocDo, gop: buocGop }[process.argv[2]]
if (!buoc) throw new Error('Dùng: node scripts/kpi/ai-decompose.mjs <do|gop>')
await buoc()
