import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { cap, clockOf, describe, drawBand, drawContext, drawMainBody, drawMainHead, parseStages, planStages, drawPane, isLive, limitName, money, span } from './draw'
import type { Activity, AgentRow, Handoff, Limit, LoopInfo, MainRow, TurnCost } from '../types'

type $ = EngineInterface

const PANE = 'workbench-agents'
const WARN = 85
const STOP = 92
const HARD = 97
const CONTEXT = 85
// The user's chosen handoff: it has disable-model-invocation, so it runs as a slash command.
const HANDOFF = 'mattpocock-skills:handoff'

const limits = atom({ plugin: 'workbench', key: 'limits' } as const, [])
const agents = atom({ plugin: 'workbench', key: 'agents' } as const, [])
const main = atom({ plugin: 'workbench', key: 'main' } as const, null)
const activity = atom({ plugin: 'workbench', key: 'activity' } as const, {})
const loop = atom({ plugin: 'workbench', key: 'loop' } as const, null)
const turnCost = atom({ plugin: 'workbench', key: 'turnCost' } as const, null)
const suggest = atom({ plugin: 'workbench', key: 'suggest' } as const, null)
const handoff = atom({ plugin: 'workbench', key: 'handoff' } as const, null)

const tierOf = (model = '') => /haiku|sonnet|opus|fable/i.exec(model)?.[0].toLowerCase() ?? model
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const idle: Activity = { steps: [], count: 0, note: '' }
const track = ($: $, agentId: string, change: (a: Activity) => Activity) =>
  update($, activity, all => ({ ...all, [agentId]: change(all[agentId] ?? idle) })).catch(() => {})

// What a subagent was asked to do: its prompt, or after a reload just its short description.
async function taskOf($: $, tasks: Map<string, string>, id: string) {
  return tasks.get(id) ?? (await $.agent.list()).find(a => a.id === id)?.description ?? ''
}

// A subagent's work as a few key stages, written by a cheap haiku call from its task and recent calls.
const summarising = new Set<string>()
async function summarise($: $, agentId: string, task: string, isOver = false) {
  if (summarising.has(agentId) || (await read($, limits)).some(l => l.percent >= STOP)) return
  summarising.add(agentId)
  try {
    const act = (await read($, activity))[agentId]
    if (!act) return
    const reply = await $.model.complete({
      model: 'haiku',
      maxTokens: 200,
      effort: 'low',
      timeoutMs: 10000,
      system: 'Summarise a coding agent\'s work as 2 to 5 key stages, like a short task list. One per line as "done|Title", "now|Title" or "next|Title". Titles are plain English, at most 6 words. No other text.',
      prompt: [
        `Task: ${task.slice(0, 1500)}`,
        act.stages ? `Previous list (keep its titles): ${act.stages.map(s => `${s.state}|${s.title}`).join('; ')}` : '',
        `Recent tool calls: ${act.steps.map(s => `${s.tool} ${s.detail}`).join('; ')}`,
        act.note ? `Last message: ${act.note}` : '',
        isOver ? 'The agent has finished.' : '',
      ].join('\n'),
    })
    const stages = reply.isAnswered ? parseStages(reply.text) : []
    if (stages.length > 0) await track($, agentId, a => ({ ...a, stages }))
  } finally {
    summarising.delete(agentId)
  }
}

// Reads the account's plan windows and context, and arms a handoff once a threshold is crossed.
async function refreshUsage($: $) {
  const usage = await $.session.usage()
  const list: Limit[] = usage.rateLimits
    .filter(l => l.kind === 'five_hour' || l.kind === 'seven_day')
    .map(l => ({ kind: l.kind, percent: l.percentUsed, resetsAt: l.resetsAt }))
  await update($, limits, old => (isSame(old, list) ? old : list))

  const top = list.reduce((max, l) => (l.percent > max.percent ? l : max), { kind: '', percent: 0 } as Limit)
  const pending = await read($, handoff)
  if (top.percent >= STOP && pending?.firedFor !== top.resetsAt) {
    const reason = `Paused at ${label(top)}`
    await arm($, { reason, firedFor: top.resetsAt ?? 'limit', isSent: false })
  } else if ((usage.context.percent ?? 0) >= CONTEXT && pending === null) {
    // shortcut: fires once per session, not again after a manual /compact; key it on compactions if that matters.
    await arm($, { reason: `Context at ${usage.context.percent}%`, firedFor: 'context', isSent: false })
  }
  return top.percent
}

async function arm($: $, next: Handoff) {
  await update($, handoff, () => next)
  $.ui.toast(`workbench: ${next.reason}. Handoff runs when this turn ends.`)
  await $.session.append({
    message: {
      type: 'user',
      content: [
        {
          type: 'text',
          text: `workbench: ${next.reason}. Start no new work and no new subagents. Finish the step you are on at a safe point, then end your turn. /${HANDOFF} will run right after.`,
        },
      ],
    },
  })
}

const label = (l: Limit) => `${l.percent}% of the ${limitName(l.kind)}`

const bar = (percent: number, width = 10) => {
  const full = Math.min(width, Math.max(0, Math.round((percent / 100) * width)))
  return '▰'.repeat(full) + '▱'.repeat(width - full)
}
// Green while there is room, yellow from the warn line, red once the guard acts.
const heat = (percent: number, warn = WARN, stop = STOP) => (percent >= stop ? 'error' : percent >= warn ? 'warning' : 'success')
const tierColor = (tier: string) => (tier === 'opus' || tier === 'fable' ? 'claude' : tier === 'sonnet' ? 'suggestion' : tier === 'haiku' ? 'success' : 'subtle')
const resets = (l: Limit) => (l.resetsAt ? `Resets ${clockOf(l.resetsAt, l.kind === 'seven_day')}` : '')

// Desktop columns are about 8.6px. With no width prop the drawing is fitted to its slot.
const drawWidth = (columns: number) => Math.min(1100, Math.max(320, Math.round(columns * 8.6)))

async function runHandoff($: $, reason: string) {
  await $.command.run({ command: HANDOFF, args: `${reason}. The next session continues this work.` })
}

// Snapshot of every subagent for the pane, plus the main loop's row.
async function refreshAgents($: $, noModel: Set<string>, mainModel: string) {
  const list = await $.agent.list()
  const rows: AgentRow[] = list
    .filter(a => a.kind === 'local_agent')
    .map(a => ({
      id: a.id,
      label: a.description || a.label,
      type: a.type,
      status: a.status,
      model: tierOf(a.model),
      tokens: a.tokenCount,
      usd: a.cost?.usd,
      startTime: a.startTime,
      hasNoModel: noModel.has(a.id),
    }))
  await update($, agents, old => (isSame(old, rows) ? old : rows))
  const [info, usage] = await Promise.all([$.session.info(), $.session.usage()])
  const row: MainRow = {
    status: info.state?.status ?? 'idle',
    // asked, not remembered: a reload forgets the module's variables
    model: tierOf(await $.session.model().catch(() => mainModel)),
    contextPercent: usage.context.percent,
    usd: usage.cost?.usd,
  }
  await update($, main, old => (isSame(old, row) ? old : row))
}

async function refreshLoop($: $) {
  const home = await $.env.get('HOME')
  const ran = await $.process.run(['python3', `${home}/.agents/loop/gate.py`, 'status'], { timeoutMs: 5000 }).catch(() => null)
  let info: LoopInfo | null = null
  if (ran?.exitCode === 0) {
    try {
      const s = JSON.parse(ran.stdout)
      const need = Array.isArray(s.needs) ? s.needs[0] : undefined
      info = { name: s.name, lane: s.lane, phase: s.phase, need: typeof need === 'string' ? need : undefined }
    } catch {
      info = null
    }
  }
  await update($, loop, old => (isSame(old, info) ? old : info))
}

async function suggestTier($: $, text: string, mainModel: string) {
  const reply = await $.model.complete({
    model: 'haiku',
    maxTokens: 5,
    effort: 'low',
    timeoutMs: 8000,
    system: 'You route coding-assistant requests to a model tier. Answer with one word: haiku (lookups, quick commands, mechanical edits), sonnet (well-specified implementation, normal debugging), or opus (architecture, subtle bugs, concurrency, long multi-step work).',
    prompt: text.slice(0, 2000),
  })
  const tier = reply.isAnswered ? /haiku|sonnet|opus/i.exec(reply.text)?.[0].toLowerCase() : undefined
  const current = tierOf(mainModel)
  await update($, suggest, () => (tier && current && tier !== current ? `Recommended: ${cap(tier)}` : null))
}

export const register: Register = on => {
  const noModel = new Set<string>()
  let mainModel = ''
  const tasks = new Map<string, string>()
  let turnStart = { at: 0, usd: 0 }
  let timer: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'workbench',
      description: 'Open the agents pane, or "/workbench handoff" to write a handoff now',
      argumentHint: '[handoff]',
    })
    timer = $.clock.every(2000, () => void refreshAgents($, noModel, mainModel).catch(() => {}))
    mainModel = await $.session.model().catch(() => '')
    void refreshLoop($)
    void refreshUsage($).catch(() => {})
    return next(e)
  })

  on('session.end', ($, e, next) => {
    timer?.cancel()
    return next(e)
  })

  on('command.run', { command: 'workbench' }, async ($, e) => {
    if (e.args.trim() === 'handoff') {
      void runHandoff($, 'Paused by hand')
      return { text: `Running /${HANDOFF}.` }
    }
    const opened = await $.ui.open({ id: PANE, title: 'Agents' })
    return { text: opened.isPlaced ? 'Agents pane opened.' : 'This surface has no panes.' }
  })

  // Model nudge: a cheap haiku call in the background, never delaying the prompt.
  on('prompt.submit', ($, e, next) => {
    if (!e.command && !e.isMeta && e.text.trim().length > 0) void suggestTier($, e.text, mainModel).catch(() => {})
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.step', async function* ($, e, next) {
    if (!e.agentId && e.model) mainModel = e.model
    return yield* next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) {
      turnStart = { at: Date.now(), usd: (await $.session.usage()).cost?.usd ?? 0 }
    }
    return next(e)
  })

  // Limit guard: past STOP no new agents; past HARD only what the handoff needs.
  on('tool.call', async ($, e, next) => {
    const top = Math.max(0, ...(await read($, limits)).map(l => l.percent))
    const tool = String(e.tool)
    if (top >= STOP && (tool === 'Agent' || tool === 'Workflow')) {
      return { deny: `workbench: plan usage at ${top}%. No new agents; finish the current step. A handoff runs when this turn ends.` }
    }
    const isHandoffWork =
      ['Write', 'Read', 'Skill', 'Glob', 'Grep', 'ToolSearch'].includes(tool) ||
      (e.tool === 'Bash' && /^\s*(echo|printf|mktemp|ls|cat|pwd|date|git (status|log|diff|branch))\b/.test(e.command))
    if (top >= HARD && !isHandoffWork) {
      return { deny: `workbench: plan usage at ${top}%. Only the handoff may run now.` }
    }
    const { agentId } = e
    const id = e.tool_use_id ?? `${tool}-${Date.now()}`
    if (agentId) {
      await track($, agentId, a => ({
        ...a,
        count: a.count + 1,
        steps: [...a.steps, { id, tool: tool.split('__').pop() ?? tool, detail: describe(e), state: 'run' as const }].slice(-6),
      }))
    }
    const ran = await next(e)
    if (agentId) {
      const state = 'deny' in ran || ('isError' in ran && ran.isError) ? ('fail' as const) : ('ok' as const)
      await track($, agentId, a => ({ ...a, steps: a.steps.map(s => (s.id === id ? { ...s, state } : s)) }))
      const count = (await read($, activity))[agentId]?.count ?? 0
      if (count === 2 || (count > 0 && count % 8 === 0)) {
        void taskOf($, tasks, agentId).then(task => summarise($, agentId, task)).catch(() => {})
      }
    } else if (!('deny' in ran)) {
      // The main agent already keeps a task list: mirror it.
      const stages = planStages(tool, e, (await read($, activity)).main?.stages ?? [])
      if (stages) {
        await track($, 'main', a => ({ ...a, stages }))
      }
    }
    await refreshUsage($).catch(() => {})
    return ran
  }).catch(($, e, next) => next(e)) // fail open: a broken guard must not block work

  // The last thing each subagent wrote, shown on its card.
  on('session.append', async ($, e, next) => {
    const { agentId, message } = e
    if (agentId && message.type === 'assistant' && Array.isArray(message.content)) {
      const said = message.content.map(b => (b.type === 'text' ? b.text : '')).join(' ').replace(/[*`#]+/g, '').replace(/\s+/g, ' ').trim()
      if (said) await track($, agentId, a => ({ ...a, note: said.slice(0, 400) }))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    if (spawned.agentId) tasks.set(spawned.agentId, `${e.description ?? ''}. ${e.prompt}`)
    if (!e.model && e.subagentType !== 'fork' && spawned.agentId) noModel.add(spawned.agentId)
    if (spawned.agentId && (await read($, agents)).length === 0) void $.ui.open({ id: PANE, title: 'Agents' })
    return spawned
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId) {
      const id = e.agentId
      if ((await read($, activity))[id]) void taskOf($, tasks, id).then(task => summarise($, id, task, true)).catch(() => {})
      return done
    }

    await refreshUsage($).catch(() => {})
    void refreshLoop($)
    // Nothing is running once the turn is over: stop the spinner on any step left open.
    if ((await read($, activity)).main?.stages?.some(s => s.state === 'now')) {
      await track($, 'main', a => ({ ...a, stages: a.stages?.map(s => (s.state === 'now' ? { ...s, state: 'todo' as const } : s)) }))
    }

    // Per-tier cost of this turn: each agent started in it by its model, the rest is the main loop's.
    const usd = ((await $.session.usage()).cost?.usd ?? 0) - turnStart.usd
    const parts = new Map<string, number>()
    for (const a of await $.agent.list()) {
      if (a.startTime < turnStart.at || !a.cost) continue
      const tier = tierOf(a.model)
      parts.set(tier, (parts.get(tier) ?? 0) + a.cost.usd)
    }
    const agentUsd = [...parts.values()].reduce((n, v) => n + v, 0)
    const mainTier = tierOf(mainModel) || 'main'
    parts.set(mainTier, (parts.get(mainTier) ?? 0) + Math.max(0, usd - agentUsd))
    const cost: TurnCost = { usd, parts: [...parts].filter(([, v]) => v >= 0.005).sort((a, b) => b[1] - a[1]) }
    await update($, turnCost, () => cost)

    const pending = await read($, handoff)
    if (pending && !pending.isSent && e.reason === 'answer') {
      await update($, handoff, () => ({ ...pending, isSent: true }))
      void runHandoff($, pending.reason)
    }
    return done
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const [ls, lp, cost, tip] = await Promise.all([read($, limits), read($, loop), read($, turnCost), read($, suggest)])
    if (e.props.hasSurvey || (ls.length === 0 && !lp && !cost && !tip)) return next(e)
    if (e.surface === 'desktop') {
      const { Svg } = $.ui.resolve(e)
      const art = drawBand({ limits: ls, loop: lp, cost, tip, warn: WARN, stop: STOP }, drawWidth(e.props.bodyColumns))
      return <Svg source={art.source} alt={art.alt} />
    }
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {ls.length > 0 && (
          <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
            {ls.map(l => (
              <Text color={heat(l.percent)}>
                {`${limitName(l.kind)} ${bar(l.percent)} ${l.percent}%${l.percent >= WARN && resets(l) ? ` · ${resets(l)}` : ''}`}
              </Text>
            ))}
          </Box>
        )}
        {(lp || cost || tip) && (
          <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
            {lp && (
              <Text>
                <Text color="planMode" bold>{`⟳ ${cap(lp.phase)}`}</Text>
                <Text dimColor>{` ${lp.name} · ${cap(lp.lane)} lane`}</Text>
                {lp.need ? <Text color="warning">{` · Needs ${lp.need}`}</Text> : ''}
              </Text>
            )}
            {cost && (
              <Text>
                <Text dimColor>{`Last turn ≈${money(cost.usd)}`}</Text>
                {cost.parts.length > 1 ? cost.parts.map(([tier, usd]) => <Text color={tierColor(tier)}>{`  ● ${cap(tier)} ${money(usd)}`}</Text>) : ''}
              </Text>
            )}
            {tip && <Text color="suggestion">{`💡 ${tip}`}</Text>}
          </Box>
        )}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const [rows, m, ls, acts] = await Promise.all([read($, agents), read($, main), read($, limits), read($, activity)])
    const now = Date.now()
    if (e.surface === 'desktop') {
      const { Box, Button, Svg } = $.ui.resolve(e)
      const art = drawPane({ agents: rows, activity: acts, now }, drawWidth(e.props.bodyColumns))
      const width = drawWidth(e.props.bodyColumns)
      const head = m && drawMainHead(m, width)
      const meter = m?.contextPercent === undefined ? null : drawContext(m.contextPercent, CONTEXT, Math.max(200, width - 80))
      const rest = drawMainBody({ main: m, activity: acts, limits: ls, warn: WARN, stop: STOP }, width)
      return (
        <Box flexDirection="column">
          <Box flexDirection="column" borderStyle="round" borderColor={m?.status === 'busy' ? 'claude' : 'subtle'} paddingX={1}>
            {head && <Svg source={head.source} alt={head.alt} />}
            <Box flexDirection="row" alignItems="center" justifyContent="space-between" columnGap={1}>
              {meter && (
                <Box flexGrow={1} flexShrink={1}>
                  <Svg source={meter.source} alt={meter.alt} />
                </Box>
              )}
              <Button key="handoff" label="Handoff" onPress={() => void runHandoff($, 'Paused by hand').catch(() => $.ui.toast('workbench: the handoff did not start.'))} />
            </Box>
            <Svg source={rest.source} alt={rest.alt} />
          </Box>
          <Svg source={art.source} alt={art.alt} />
        </Box>
      )
    }
    const { Box, Button, Text } = $.ui.resolve(e)
    const running = rows.filter(isLive).length
    const failed = rows.filter(a => a.status === 'failed' || a.status === 'killed').length
    const gauge = (name: string, percent: number, note: string, color: string) => (
      <Box flexDirection="row" columnGap={1}>
        <Text dimColor>{name.padEnd(8)}</Text>
        <Text color={color}>{`${bar(percent, 16)} ${percent}%`}</Text>
        {note ? <Text dimColor>{note}</Text> : ''}
      </Box>
    )
    return (
      <Box flexDirection="column" rowGap={1}>
        <Box flexDirection="row" columnGap={2}>
          {m?.contextPercent !== undefined && gauge('Context', m.contextPercent, '', heat(m.contextPercent, 70, CONTEXT))}
          <Button key="handoff" label="Handoff" onPress={() => void runHandoff($, 'Paused by hand').catch(() => $.ui.toast('workbench: the handoff did not start.'))} />
        </Box>
        {m && (
          <Box flexDirection="column" borderStyle="round" borderColor={m.status === 'busy' ? 'claude' : 'subtle'} paddingX={1}>
            <Box flexDirection="row" justifyContent="space-between">
              <Text bold>
                <Text color={tierColor(m.model)}>{'◆ '}</Text>
                {`Main Agent · ${cap(m.model || '?')}`}
              </Text>
              <Text color={m.status === 'busy' ? 'claude' : 'subtle'}>{cap(m.status)}</Text>
            </Box>
            {ls.map(l => gauge(l.kind === 'five_hour' ? '5-Hour' : 'Weekly', l.percent, resets(l) ?? '', heat(l.percent)))}
            {(acts.main?.stages ?? []).map(s => (
              <Text dimColor={s.state !== 'now'} wrap="truncate">{`${s.state === 'done' ? '✓' : s.state === 'now' ? '◐' : '○'} ${s.title}`}</Text>
            ))}
            {m.usd !== undefined && <Text dimColor>{`Session cost ≈${money(m.usd)}`}</Text>}
          </Box>
        )}
        <Text bold>
          {'Subagents  '}
          <Text color="claude">{running ? `${running} Running  ` : ''}</Text>
          <Text color="success">{rows.length - running - failed ? `${rows.length - running - failed} Done  ` : ''}</Text>
          <Text color="error">{failed ? `${failed} Failed` : ''}</Text>
        </Text>
        {rows.length === 0 && <Text dimColor>None yet. They show up here as they start.</Text>}
        {rows
          .slice()
          .sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || b.startTime - a.startTime)
          .map(a => {
            const live = isLive(a)
            const color = live ? 'claude' : a.status === 'completed' ? 'success' : 'error'
            return (
              <Box flexDirection="column" borderStyle="round" borderColor={live ? 'claude' : 'subtle'} paddingX={1}>
                <Text bold={live} wrap="truncate">
                  <Text color={color}>{live ? '● ' : a.status === 'completed' ? '✓ ' : '✗ '}</Text>
                  {a.label}
                </Text>
                <Text>
                  <Text color={tierColor(a.model)}>{cap(a.model || '?')}</Text>
                  <Text dimColor>
                    {` · ${a.type}${live ? ` · ${span(Math.round((now - a.startTime) / 1000))}` : ` · ${cap(a.status)}`} · ${Math.round(a.tokens / 1000)}k tokens${a.usd !== undefined ? ` · ≈${money(a.usd)}` : ''}`}
                  </Text>
                </Text>
                {(acts[a.id]?.stages ?? []).map(s => (
                  <Text dimColor={s.state !== 'now'} wrap="truncate">{`${s.state === 'done' || a.status === 'completed' ? '✓' : s.state === 'now' ? '◐' : '○'} ${s.title}`}</Text>
                ))}
                {(acts[a.id]?.steps ?? []).slice(-1).map(s => (
                  <Text dimColor={s.state !== 'run'} wrap="truncate">{`${s.state === 'run' ? '▶' : s.state === 'ok' ? '✓' : '✗'} ${s.tool} ${s.detail}`}</Text>
                ))}
                {acts[a.id]?.note ? <Text dimColor wrap="truncate">{`“${acts[a.id]?.note}”`}</Text> : ''}
                {a.hasNoModel && <Text color="warning">⚠ No model set, inherited the session model</Text>}
              </Box>
            )
          })}
      </Box>
    )
  })
}
