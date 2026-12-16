// Desktop drawings: pure functions from state to SVG, so they can be rendered outside the app.
import type { Activity, AgentRow, Limit, Stage, LoopInfo, MainRow, TurnCost } from '../types'

export type Drawing = { source: string; width: number; height: number; alt: string }

export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
export const money = (usd: number) => `$${usd.toFixed(2)}`
export const span = (secs: number) => (secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`)
export const isLive = (a: AgentRow) => a.status === 'running' || a.status === 'pending' || a.status === 'waiting'
export const limitName = (kind: string) => (kind === 'five_hour' ? '5-Hour Limit' : kind === 'seven_day' ? 'Weekly Limit' : cap(kind))
export const clockOf = (iso?: string, withDay = false) => {
  if (!iso) return ''
  const d = new Date(iso)
  const day = withDay ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ` : ''
  return `${day}${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// One line saying what a tool call is working on.
export const describe = (input: object) => {
  const i = input as Record<string, unknown>
  const path = i.file_path ?? i.notebook_path
  const raw = typeof path === 'string' ? path.split('/').slice(-2).join('/') : (i.description ?? i.command ?? i.pattern ?? i.query ?? i.url ?? i.skill ?? '')
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 160)
}

export const parseStages = (reply: string): Stage[] =>
  [...reply.matchAll(/^\W*(done|now|next)\s*[|:]\s*(.+)$/gim)]
    .slice(0, 5)
    .map(m => ({ state: m[1]!.toLowerCase() === 'next' ? 'todo' : (m[1]!.toLowerCase() as Stage['state']), title: m[2]!.trim().slice(0, 80) }))

// The main agent's own task list, read off the call that changes it; undefined for other tools.
export const planStages = (tool: string, input: object, old: Stage[]): Stage[] | undefined => {
  const i = input as { items?: unknown; todos?: unknown; advance?: boolean; done?: number[]; start?: number }
  // wrap_up ends the turn and ticks off the whole list without another plan call.
  if (tool.endsWith('wrap_up')) return old.length ? old.map(s => ({ ...s, state: 'done' as const })) : undefined
  const isPlan = tool.endsWith('update_plan')
  const list = isPlan ? i.items : tool === 'TodoWrite' ? i.todos : undefined
  if (Array.isArray(list)) {
    return list.map((t: { content?: string; status?: string }) => ({
      title: String(t.content ?? ''),
      state: t.status === 'completed' ? 'done' : t.status === 'in_progress' ? 'now' : 'todo',
    }))
  }
  if (!isPlan) return undefined
  const next = old.map((s, n) => (i.done?.includes(n + 1) || (i.advance && s.state === 'now') ? { ...s, state: 'done' as const } : s))
  const at = i.start ? i.start - 1 : i.advance ? next.findIndex(s => s.state === 'todo') : -1
  return next.map((s, n) => (n === at ? { ...s, state: 'now' as const } : s))
}

const heat = (percent: number, warn: number, stop: number) => (percent >= stop ? 'bad' : percent >= warn ? 'warn' : 'good')
const tier = (model: string) => (['haiku', 'sonnet', 'opus', 'fable'].includes(model) ? model : 'other')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Average glyph width of the UI font is about 0.55em; good enough to truncate and to place chips.
const textWidth = (s: string, size: number) => s.length * size * 0.56
const fit = (s: string, width: number, size: number) => {
  const max = Math.max(4, Math.floor(width / (size * 0.56)))
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

const STYLE = `<style>
text{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-variant-numeric:tabular-nums}
.ink{fill:#1f1e1d}.dim{fill:#76746d}.card{fill:#fff;stroke:#e6e4dd}.live{stroke:#d97757}.track{fill:#ecebe6}
.good{fill:#3a9d6a}.warn{fill:#d08a12}.bad{fill:#d1453b}.accent{fill:#c4633f}
.haiku{fill:#3a9d6a}.sonnet{fill:#3b7dd8}.opus{fill:#c4633f}.fable{fill:#8a63d2}.other{fill:#8b897f}
.ring{fill:none;stroke:#cfcdc5;stroke-width:1.8}.spin{fill:none;stroke:#d97757;stroke-width:1.8;stroke-linecap:round}.dash{fill:none;stroke:#a5a39a;stroke-width:1.5;stroke-dasharray:3 2.6}.wash{opacity:.14}.line{stroke:#e2e0d8;stroke-width:1.5}.note{fill:#f4f3ee}
text.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
@media (prefers-color-scheme:dark){.ink{fill:#f1efe8}.dim{fill:#a3a198}.card{fill:#2b2a28;stroke:#403e3a}.live{stroke:#d97757}.track{fill:#434139}
.good{fill:#5cc48d}.warn{fill:#eab04a}.bad{fill:#f07167}.accent{fill:#e58e6c}
.haiku{fill:#5cc48d}.sonnet{fill:#74a9f5}.opus{fill:#e58e6c}.fable{fill:#b397ee}.other{fill:#a3a198}.ring{stroke:#57554e}.wash{opacity:.2}.line{stroke:#46443e}.note{fill:#232220}}
</style>`

const text = (x: number, y: number, s: string, cls = 'ink', size = 13, weight = 400, anchor = 'start') =>
  `<text x="${x}" y="${y}" class="${cls}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(s)}</text>`
const rect = (x: number, y: number, w: number, h: number, r: number, cls: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`
const bar = (x: number, y: number, w: number, percent: number, cls: string) =>
  rect(x, y, w, 8, 4, 'track') + (percent > 0 ? rect(x, y, Math.max(8, (w * Math.min(100, percent)) / 100), 8, 4, cls) : '')
// A tinted pill with coloured text; returns its markup and width.
const pill = (x: number, y: number, label: string, cls: string) => {
  const w = Math.round(textWidth(label, 11.5) + 18)
  return { w, svg: rect(x, y, w, 20, 10, `${cls} wash`) + text(x + w / 2, y + 14, label, cls, 11.5, 600, 'middle') }
}
const doc = (width: number, height: number, body: string, alt: string): Drawing => ({
  source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${STYLE}${body}</svg>`,
  width,
  height,
  alt,
})

export type Band = { limits: Limit[]; loop: LoopInfo | null; cost: TurnCost | null; tip: string | null; warn: number; stop: number }

export function drawBand({ limits, loop, cost, tip, warn, stop }: Band, width: number): Drawing {
  let body = ''
  let y = 0
  const said: string[] = []
  if (limits.length > 0) {
    // One line per gauge: short name, bar, percent (and the reset once it matters).
    const each = (width - 24 - 24 * (limits.length - 1)) / limits.length
    const noteOf = (l: Limit) => (l.percent >= warn && l.resetsAt ? ` · Resets ${clockOf(l.resetsAt, l.kind === 'seven_day')}` : '')
    const right = Math.max(...limits.map(l => textWidth(`${l.percent}%${noteOf(l)}`, 11.5))) + 10
    limits.forEach((l, i) => {
      const x = 12 + i * (each + 24)
      const cls = heat(l.percent, warn, stop)
      const note = noteOf(l)
      const name = l.kind === 'five_hour' ? '5-Hour' : l.kind === 'seven_day' ? 'Weekly' : cap(l.kind)
      const left = 52
      body += text(x, y + 14, name, 'dim', 11.5, 500)
      body += bar(x + left, y + 6, Math.max(24, each - left - right), l.percent, cls)
      body += text(x + left + Math.max(24, each - left - right) + 8, y + 14, `${l.percent}%${note}`, cls, 11.5, 700)
      said.push(`${limitName(l.kind)} ${l.percent}%${note}`)
    })
    y += 20
  }
  // One quiet line under the gauges; it wraps only when it has to.
  let x = 12
  const place = (w: number) => {
    if (x > 12 && x + w * 0.9 > width - 12) {
      x = 12
      y += 22
    }
    const at = x
    x += w + 18
    return at
  }
  const rowStart = y
  if (loop) {
    const phase = cap(loop.phase)
    const lead = textWidth(phase, 11.5) + 8
    const rest = `${loop.name}${loop.need ? ` · Needs ${loop.need}` : ''}`
    const label = fit(rest, width - 40 - lead, 11.5)
    const at = place(lead + textWidth(label, 11.5))
    body += text(at, y + 17, phase, 'fable', 11.5, 700) + text(at + lead, y + 17, label, 'dim', 11.5)
    said.push(`Loop ${loop.phase}: ${rest}`)
  }
  if (cost) {
    const head = `Last turn ${money(cost.usd)}`
    const parts = cost.parts.filter(([, v]) => v >= 0.05)
    const split = parts.length > 1 ? `(${parts.map(([t, v]) => `${cap(t)} ${money(v)}`).join(', ')})` : ''
    const lead = textWidth(head, 11.5) + 6
    const at = place(lead + textWidth(split, 11))
    body += text(at, y + 17, head, 'ink', 11.5, 600) + text(at + lead, y + 17, split, 'dim', 11)
    said.push(`${head} ${split}`)
  }
  if (tip) {
    const at = place(textWidth(tip, 11.5))
    body += text(at, y + 17, tip, 'sonnet', 11.5, 600)
    said.push(tip)
  }
  const height = loop || cost || tip ? y + 24 : rowStart
  return doc(width, height, body, said.join('. '))
}

export type Pane = { main: MainRow | null; agents: AgentRow[]; activity: Record<string, Activity>; limits: Limit[]; now: number; warn: number; stop: number; context: number }

// Splits text into at most `lines` lines that fit the width.
const wrap = (s: string, width: number, size: number, lines: number) => {
  const max = Math.max(12, Math.floor(width / (size * 0.53)))
  const out: string[] = []
  let rest = s
  while (rest && out.length < lines) {
    if (rest.length <= max) {
      out.push(rest)
      break
    }
    const space = rest.lastIndexOf(' ', max)
    const at = space > max / 2 ? space : max
    out.push(out.length === lines - 1 ? `${rest.slice(0, max - 1)}…` : rest.slice(0, at))
    rest = rest.slice(at).trim()
  }
  return out
}

const tokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`)

// A task list: done ticked, the current one spinning, the rest dashed.
function checklist(stages: Stage[], x: number, y: number, width: number, isOver: boolean, isWorking: boolean) {
  let body = ''
  stages.forEach((s, i) => {
    const cy = y + 12 + i * 26
    const state = isOver ? 'done' : s.state === 'now' && !isWorking ? 'todo' : s.state
    if (state === 'done') {
      body += `<circle cx="${x + 7}" cy="${cy}" r="7" class="good wash"/>` + text(x + 7, cy + 4, '✓', 'good', 11, 700, 'middle')
    } else if (state === 'now') {
      body += `<circle cx="${x + 7}" cy="${cy}" r="6" class="ring"/><path d="M${x + 7} ${cy - 6}a6 6 0 0 1 6 6" class="spin"><animateTransform attributeName="transform" type="rotate" from="0 ${x + 7} ${cy}" to="360 ${x + 7} ${cy}" dur="1s" repeatCount="indefinite"/></path>`
    } else {
      body += `<circle cx="${x + 7}" cy="${cy}" r="6" class="dash"/>`
    }
    body += text(x + 26, cy + 4, fit(s.title, width - 26, 13), state === 'now' ? 'ink' : 'dim', 13, state === 'now' ? 600 : 400)
  })
  return { h: stages.length * 26, svg: body }
}

// A subagent's card: header, its key stages, what it is doing now, and the last thing it wrote.
function card(a: AgentRow, act: Activity | undefined, y: number, width: number, now: number) {
  const live = isLive(a)
  const [mark, cls] = live ? ['●', 'accent'] : a.status === 'completed' ? ['✓', 'good'] : ['✗', 'bad']
  const right = width - 20
  const time = live ? span(Math.round((now - a.startTime) / 1000)) : a.status === 'completed' ? 'Done' : cap(a.status)
  let body = text(22, y + 26, mark, cls, 13, 700) + text(40, y + 26, fit(a.label, width - 160, 14), 'ink', 14, 650)
  body += text(right, y + 26, time, live ? 'accent' : 'dim', 12, 600, 'end')
  const model = pill(40, y + 36, cap(a.model || 'unknown'), tier(a.model))
  const meta = [a.type, `${tokens(a.tokens)} tokens`, a.usd !== undefined ? `≈ ${money(a.usd)}` : '', act?.count ? `${act.count} tool call${act.count === 1 ? '' : 's'}` : '']
  body += model.svg + text(40 + model.w + 10, y + 50, fit(meta.filter(Boolean).join(' · '), width - 70 - model.w, 11.5), 'dim', 11.5)
  let cy = y + 66

  if (act?.stages?.length) {
    const list = checklist(act.stages, 40, cy, width - 60, a.status === 'completed', live)
    body += list.svg
    cy += list.h
  }
  if (live) {
    const step = act?.steps.at(-1)
    const line = step ? `${step.state === 'run' ? 'Now' : 'Last'}: ${step.tool} ${step.detail}` : 'Thinking. Its next tool call shows up here.'
    body += text(40, cy + 16, fit(line, width - 60, 11.5), step ? 'dim mono' : 'dim', 11)
    cy += 24
  }

  const said = act?.note ? wrap(act.note, width - 80, 12, live ? 2 : 3) : []
  if (said.length > 0) {
    cy += 6
    body += rect(40, cy, width - 60, said.length * 17 + 12, 8, 'note')
    said.forEach((line, i) => (body += text(50, cy + 19 + i * 17, line, 'dim', 12)))
    cy += said.length * 17 + 12
  }
  if (a.hasNoModel) {
    body += text(40, cy + 16, '⚠ No model set, so it inherited the session model', 'warn', 11.5, 600)
    cy += 22
  }
  const h = cy - y + 12
  const stripe = rect(4, y + 12, 3.5, h - 24, 1.75, tier(a.model))
  return { h, svg: rect(4, y, width - 8, h, 12, `card${live ? ' live' : ''}`) + stripe + body }
}

// The Main Agent card in three strips without a background: the app's own box draws
// the card, so a real button can sit inside it beside the context bar.
export function drawMainHead(main: MainRow, width: number): Drawing {
  const busy = main.status === 'busy'
  const state = busy ? '● Working' : main.status === 'waiting' ? '● Waiting' : '● Idle'
  const right = main.usd !== undefined ? `${state}  ·  ≈ ${money(main.usd)}` : state
  const body =
    text(2, 20, 'Main Agent', 'ink', 15, 700) +
    pill(2 + textWidth('Main Agent', 15) + 10, 4.5, cap(main.model || 'unknown'), tier(main.model)).svg +
    text(width - 2, 20, right, busy ? 'accent' : 'dim', 12, 600, 'end')
  return doc(width, 32, body, `Main Agent ${cap(main.model)} ${right}`)
}

export function drawContext(percent: number, stop: number, width: number): Drawing {
  const cls = heat(percent, 70, stop)
  const body = text(2, 11, 'Context', 'dim', 12, 500) + text(width - 2, 11, `${percent}%`, cls, 12.5, 700, 'end') + bar(2, 19, width - 4, percent, cls)
  return doc(width, 30, body, `Context ${percent}%`)
}

export function drawMainBody({ main, activity, limits, warn, stop }: Pick<Pane, 'main' | 'activity' | 'limits' | 'warn' | 'stop'>, width: number): Drawing {
  let body = ''
  let y = 6
  const said: string[] = []
  for (const l of limits) {
    const cls = heat(l.percent, warn, stop)
    const note = l.resetsAt ? ` · Resets ${clockOf(l.resetsAt, l.kind === 'seven_day')}` : ''
    body += text(2, y + 10, `${limitName(l.kind)}${note}`, 'dim', 12, 500) + text(width - 2, y + 10, `${l.percent}%`, cls, 12.5, 700, 'end')
    body += bar(2, y + 18, width - 4, l.percent, cls)
    y += 40
    said.push(`${limitName(l.kind)} ${l.percent}%`)
  }
  const plan = activity.main?.stages ?? []
  if (plan.length) {
    body += `<line x1="2" y1="${y}" x2="${width - 2}" y2="${y}" class="line"/>`
    y += 8
    const list = checklist(plan, 2, y, width - 4, false, main?.status === 'busy')
    body += list.svg
    y += list.h
    said.push(plan.map(s => `${s.title}: ${s.state}`).join(', '))
  }
  return doc(width, y + 4, body, said.join('. '))
}

export function drawPane({ agents, activity, now }: Pick<Pane, 'agents' | 'activity' | 'now'>, width: number): Drawing {
  let body = ''
  let y = 4
  const inner = width - 8
  const said: string[] = []
  const running = agents.filter(isLive).length
  const failed = agents.filter(a => a.status === 'failed' || a.status === 'killed').length
  const done = agents.length - running - failed
  body += text(8, y + 14, 'Subagents', 'ink', 15, 700)
  let px = width - 4
  for (const [n, word, cls] of [[failed, 'Failed', 'bad'], [done, 'Done', 'good'], [running, 'Running', 'opus']] as const) {
    if (!n) continue
    const w = pill(0, 0, `${n} ${word}`, cls).w
    px -= w
    body += pill(px, y, `${n} ${word}`, cls).svg
    px -= 6
  }
  said.push(`Subagents: ${running} running, ${done} done, ${failed} failed`)
  y += 30
  if (agents.length === 0) {
    body += rect(4, y, inner, 56, 12, 'card') + text(width / 2, y + 33, 'No subagents yet. They appear here as they start.', 'dim', 12, 400, 'middle')
    y += 64
  }
  // Every running agent, then the newest finished ones: an SVG has a size cap.
  const sorted = agents.slice().sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || b.startTime - a.startTime)
  const shown = sorted.slice(0, Math.max(running, 8))
  for (const a of shown) {
    const c = card(a, activity[a.id], y, width, now)
    body += c.svg
    const step = activity[a.id]?.steps.at(-1)
    said.push(`${a.label}: ${a.status}${isLive(a) && step ? `, ${step.tool} ${step.detail}` : ''}`)
    y += c.h + 10
  }
  if (sorted.length > shown.length) {
    body += text(width / 2, y + 14, `${sorted.length - shown.length} older agents not shown`, 'dim', 11.5, 400, 'middle')
    y += 24
  }
  return doc(width, y + 4, body, said.join('. '))
}
