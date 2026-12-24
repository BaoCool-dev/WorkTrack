// Đo tải WorkTrack với 200 người dùng ảo đồng thời (NFR-01, NFR-02, NFR-05). Viết cho k6 2.x.
//
// Hai kịch bản chạy song song, cùng 200 tài khoản: "http" thao tác API, "ws" giữ kết nối bảng Kanban.
// Chỉ số liệu có tag phase=hold (đã đủ VU) được dùng để kết luận.
//
// Biến môi trường:
//   BASE_URL     bắt buộc. Chỉ nhận localhost hoặc TEMP_URL bên dưới, URL khác thì dừng ngay.
//   TOKENS_FILE  bắt buộc. JSON [{email, role, userId, projectId, token}], để NGOÀI repo (scripts/load/login.py).
//   VUS=200  RAMP_S=120  HOLD_S=600  THINK_MIN=3  THINK_MAX=8  OUT=<file JSON tóm tắt>
import http from 'k6/http'
import exec from 'k6/execution'
import { sleep } from 'k6'
import { SharedArray } from 'k6/data'
import { Counter, Rate } from 'k6/metrics'
import { WebSocket } from 'k6/websockets'

const BASE = (__ENV.BASE_URL || '').replace(/\/$/, '')
// Danh sách cho phép cố định: chỉ máy chủ tạm. Máy chủ thật không bao giờ được nằm ở đây.
const TEMP_URL = 'https://172-197-220-54.sslip.io'
if (BASE !== TEMP_URL && !/^http:\/\/localhost(:\d+)?$/.test(BASE)) {
  throw new Error(`BASE_URL không phải localhost hoặc ${TEMP_URL}: "${BASE}"`)
}
const API = `${BASE}/api/v1`
const VUS = Number(__ENV.VUS || 200)
const RAMP_S = Number(__ENV.RAMP_S || 120)
const HOLD_S = Number(__ENV.HOLD_S || 600)
const THINK_MIN = Number(__ENV.THINK_MIN || 3)
const THINK_MAX = Number(__ENV.THINK_MAX || 8)
const END_MS = (RAMP_S + HOLD_S) * 1000

const users = new SharedArray('users', () => JSON.parse(open(__ENV.TOKENS_FILE)))
if (users.length < VUS) throw new Error(`Chỉ có ${users.length} token cho ${VUS} VU`)

const OPS = ['board', 'board_tasks', 'task_move', 'timelog_create', 'subtask_create', 'subtask_delete',
  'notif_unread', 'task_create', 'task_update', 'report_project', 'report_company']
const READ_ONLY = ['board', 'board_tasks', 'notif_unread'] // không nằm trong ngưỡng 500 ms của đề bài, vẫn báo cáo

const http409 = new Counter('http_409')
const http422 = new Counter('http_422')
const http429 = new Counter('http_429')
const http5xx = new Counter('http_5xx')
const http0 = new Counter('http_no_response')
const http4xxOther = new Counter('http_4xx_other')
const wsOpenOk = new Rate('ws_open_ok')
const wsDropped = new Counter('ws_dropped') // máy chủ hoặc mạng ngắt trước khi hết giờ đo
const wsEvents = new Counter('ws_events')

const thresholds = {
  'http_req_failed{phase:hold}': ['rate<0.01'],
  'http_req_duration{phase:hold}': ['p(95)<=500'],
  'http_reqs{phase:hold}': ['count>=0'],
  ws_open_ok: ['rate>0.99'],
}
for (const op of OPS) {
  thresholds[`http_req_duration{name:${op},phase:hold}`] = [READ_ONLY.includes(op) ? 'max>=0' : 'p(95)<=500']
  thresholds[`http_req_failed{name:${op},phase:hold}`] = ['rate>=0']
  thresholds[`http_reqs{name:${op},phase:hold}`] = ['count>=0']
}
for (const m of ['http_409', 'http_422', 'http_429', 'http_5xx', 'http_no_response', 'http_4xx_other']) {
  thresholds[`${m}{phase:hold}`] = ['count>=0']
}

const stages = [{ duration: `${RAMP_S}s`, target: VUS }, { duration: `${HOLD_S}s`, target: VUS }]
export const options = {
  scenarios: {
    http: { executor: 'ramping-vus', exec: 'httpUser', startVUs: 0, stages, gracefulStop: '30s' },
    ws: { executor: 'ramping-vus', exec: 'wsUser', startVUs: 0, stages, gracefulStop: '30s' },
  },
  thresholds,
  summaryTrendStats: ['count', 'avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  systemTags: ['status', 'method', 'name', 'scenario', 'error_code', 'proto'], // bỏ url để token WS không vào kết quả
}

const elapsed = () => Date.now() - exec.scenario.startTime
const phase = () => (elapsed() >= RAMP_S * 1000 ? 'hold' : 'ramp')

// Mỗi VU chạy MỘT lượt dài tới hết giờ, nên số thứ tự lượt (duy nhất trong kịch bản) = số thứ tự tài khoản.
function me() {
  const i = exec.scenario.iterationInTest
  return i < VUS ? users[i] : null
}

function track(res, ph) {
  const t = { phase: ph }
  if (res.status === 0) http0.add(1, t)
  else if (res.status === 409) http409.add(1, t)
  else if (res.status === 422) http422.add(1, t)
  else if (res.status === 429) http429.add(1, t)
  else if (res.status >= 500) http5xx.add(1, t)
  else if (res.status >= 400) http4xxOther.add(1, t)
  if (res.status === 0 || res.status >= 400) {
    console.warn(`${res.request.method} ${res.request.url.replace(BASE, '').split('?')[0]} -> ${res.status} ${res.error || String(res.body).slice(0, 200)}`)
  }
  return res
}

export function httpUser() {
  const u = me()
  if (!u) return sleep(1)
  if (exec.scenario.iterationInTest === 0) console.log(`SCENARIO_START ${exec.scenario.startTime}`) // để khớp log máy chủ
  // Accept-Encoding như trình duyệt: k6 mặc định không xin nén, còn Caddy bật gzip.
  const headers = { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip, deflate, br' }
  const call = (name, method, path, body) => {
    const ph = phase()
    return track(http.request(method, API + path, body === undefined ? null : JSON.stringify(body),
      { headers, tags: { name, phase: ph } }), ph)
  }
  const projects = [...new Set(users.map((x) => x.projectId))]
  let columns = null // [Tồn đọng, Cần làm]
  let mine = null // việc riêng, luôn giữ bản mới nhất (version)
  let members = []

  // Giao diện tải cấu hình bảng và danh sách thẻ song song.
  const openBoard = () => {
    const ph = phase()
    const [b, t] = http.batch([
      ['GET', `${API}/projects/${u.projectId}/board`, null, { headers, tags: { name: 'board', phase: ph } }],
      ['GET', `${API}/projects/${u.projectId}/board/tasks`, null, { headers, tags: { name: 'board_tasks', phase: ph } }],
    ])
    track(b, ph)
    track(t, ph)
    if (b.status !== 200 || t.status !== 200) return
    if (!columns) columns = b.json('columns').filter((c) => c.statusGroup === 'todo').slice(0, 2)
    const items = t.json('items')
    if (u.role !== 'ceo') mine = items.find((x) => x.assignee && x.assignee.id === u.userId && x.title.startsWith('[Riêng]')) || mine
    if (!members.length) members = [...new Set(items.filter((x) => x.assignee).map((x) => x.assignee.id))]
  }
  const keep = (res) => { if (res.status === 200) mine = res.json() }
  const move = () => {
    const to = mine.column.id === columns[0].id ? columns[1] : columns[0]
    keep(call('task_move', 'POST', `/tasks/${mine.id}/move`, { columnId: to.id, position: 0, version: mine.version }))
  }
  const logTime = () => call('timelog_create', 'POST', `/tasks/${mine.id}/time-logs`, { minutes: 1, note: 'Đo tải' })
  const subtask = () => {
    const r = call('subtask_create', 'POST', `/tasks/${mine.id}/subtasks`, { title: 'Việc con đo tải', description: '' })
    if (r.status === 201) call('subtask_delete', 'DELETE', `/subtasks/${r.json('id')}`)
  }
  const createTask = () => call('task_create', 'POST', `/projects/${u.projectId}/tasks`, {
    title: `Việc tạo khi đo tải ${Date.now()}`, description: 'Tạo bởi kịch bản k6.', storyPoint: 3,
    assigneeId: members[Math.floor(Math.random() * members.length)], dueDate: null, labelIds: [],
  })
  const updateTask = () => keep(call('task_update', 'PUT', `/tasks/${mine.id}`, {
    title: mine.title, description: `Sửa lúc ${new Date().toISOString()}`, storyPoint: mine.storyPoint,
    assigneeId: mine.assignee.id, dueDate: mine.dueDate, labelIds: mine.labels.map((l) => l.id),
  }))
  const unread = () => call('notif_unread', 'GET', '/me/notifications/unread-count')
  const projectReport = (id) => call('report_project', 'GET', `/projects/${id}/reports`)
  const companyReport = () => call('report_company', 'GET', '/reports/company')

  const mix = {
    member: [[35, openBoard], [25, move], [15, logTime], [15, subtask], [10, unread]],
    manager: [[35, openBoard], [20, createTask], [15, updateTask], [15, move], [15, () => projectReport(u.projectId)]],
  }[u.role]

  if (u.role !== 'ceo') {
    openBoard()
    if (!mine || !columns) throw new Error(`${u.email}: không tìm thấy việc riêng`)
  }
  let turn = 0
  for (;;) {
    sleep(THINK_MIN + Math.random() * (THINK_MAX - THINK_MIN))
    if (elapsed() >= END_MS - 1000) return
    if (u.role === 'ceo') {
      if (turn++ % 2 === 0) companyReport()
      else projectReport(projects[Math.floor(Math.random() * projects.length)])
      continue
    }
    let r = Math.random() * 100
    for (const [w, fn] of mix) {
      if (r < w) { fn(); break }
      r -= w
    }
  }
}

export function wsUser() {
  const u = me()
  if (!u) return sleep(1)
  const url = `${API.replace(/^http/, 'ws')}/projects/${u.projectId}/ws?access_token=${encodeURIComponent(u.token)}`
  const connect = () => {
    let opened = false
    let ending = false
    const ws = new WebSocket(url, null, { headers: { Origin: BASE }, tags: { name: 'ws_board' } })
    ws.onopen = () => {
      opened = true
      wsOpenOk.add(true)
      setTimeout(() => { ending = true; ws.close() }, Math.max(0, END_MS - 1000 - elapsed()))
    }
    ws.onmessage = () => wsEvents.add(1)
    ws.onerror = (e) => {
      if (!opened) wsOpenOk.add(false)
      if (!ending) console.warn(`ws ${u.email}: ${String(e.error).replace(/access_token=\S+/g, 'access_token=…')}`)
    }
    ws.onclose = () => {
      if (ending) return
      if (opened) wsDropped.add(1)
      if (elapsed() < END_MS - 5000) setTimeout(connect, 2000) // giao diện cũng tự nối lại
    }
  }
  connect()
}

export function handleSummary(data) {
  const out = { config: { base: BASE, vus: VUS, rampS: RAMP_S, holdS: HOLD_S, think: [THINK_MIN, THINK_MAX] },
    finishedAt: new Date().toISOString(), testRunDurationMs: data.state.testRunDurationMs, metrics: data.metrics }
  const m = data.metrics
  const v = (k, f) => { const x = m[k] && m[k].values[f]; return x === undefined || x === null ? '-' : Math.round(x * 100) / 100 }
  const rows = OPS.map((op) => {
    const d = `http_req_duration{name:${op},phase:hold}`
    return [op.padEnd(16), v(`http_reqs{name:${op},phase:hold}`, 'count'), v(d, 'med'), v(d, 'p(95)'), v(d, 'max'),
      v(`http_req_failed{name:${op},phase:hold}`, 'rate')].join('\t')
  })
  const tot = ['TONG'.padEnd(16), v('http_reqs{phase:hold}', 'count'), v('http_req_duration{phase:hold}', 'med'),
    v('http_req_duration{phase:hold}', 'p(95)'), v('http_req_duration{phase:hold}', 'max'), v('http_req_failed{phase:hold}', 'rate')].join('\t')
  const errs = ['http_409', 'http_422', 'http_429', 'http_5xx', 'http_no_response', 'http_4xx_other'].map((k) => `${k}=${v(`${k}{phase:hold}`, 'count')}`).join(' ')
  const text = `\nthao_tac\tso_req\tp50\tp95\tmax\tloi (giai đoạn giữ, ms)\n${rows.join('\n')}\n${tot}\n${errs}\n` +
    `ws: mở được=${v('ws_open_ok', 'rate')} phiên=${v('ws_sessions', 'count')} bị ngắt=${v('ws_dropped', 'count')} sự kiện=${v('ws_events', 'count')}\n`
  const res = { stdout: text }
  if (__ENV.OUT) res[__ENV.OUT] = JSON.stringify(out, null, 1)
  return res
}
