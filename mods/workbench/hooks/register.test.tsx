import { expect, mock, test } from 'claude-code/testing'
import { drawMainBody, drawPane } from './draw'

const usageAt = (percent: number, context = 10) => ({
  value: {
    startedAt: 0,
    context: { window: 200000, percent: context },
    rateLimits: [{ kind: 'five_hour', percentUsed: percent, resetsAt: '2026-12-16T14:20:00Z' }],
    cost: { usd: 1 },
  },
})

function engine(on: any, percent: { now: number }, context = { now: 10 }, list: any[] = [], isClockMocked = false) {
  const commands: string[] = []
  const notes: string[] = []
  on('session.usage', () => usageAt(percent.now, context.now))
  on('session.model', () => ({ value: 'claude-sonnet-5-5' }))
  on('session.info', () => ({ value: { transcriptPath: '', state: { status: 'busy' } } }))
  on('agent.list', () => ({ value: list }))
  on('command.register', () => ({ value: { command: 'workbench' } }))
  on('command.run', (_: unknown, e: { command: string; args: string }) => {
    commands.push(`/${e.command} ${e.args}`)
    return { text: '' }
  })
  on('session.append', (_: unknown, e: any, next: any) => {
    notes.push(e.message.content[0].text)
    return next(e)
  })
  if (!isClockMocked) on('clock.every', () => ({ value: undefined }))
  on('env.get', () => ({ value: '/nohome' }))
  on('process.run', () => ({ value: { exitCode: 2, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('ui.toast', () => ({ value: {} }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', (_: unknown, e: any) => ({ text: e.answer }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  return { commands, notes }
}

test('under the warn line nothing is blocked', async ($, on) => {
  engine(on, { now: 40 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/x' })
  const ran = await $.tool.call({ tool: 'Agent', description: 'd', prompt: 'p', subagent_type: 'Explore' } as any)
  expect(ran.deny).toBeUndefined()
})

test('at 92% new agents are denied, a handoff is armed and runs at turn end', async ($, on) => {
  const pct = { now: 40 }
  const { commands, notes } = engine(on, pct)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  pct.now = 93
  await $.tool.call({ tool: 'Read', file_path: '/x' }) // the read after it sees 93%
  expect(notes.some(n => n.includes('93%'))).toBe(true)

  const agent = await $.tool.call({ tool: 'Agent', description: 'd', prompt: 'p', subagent_type: 'Explore' } as any)
  expect(agent.deny).toMatch(/no new agents/i)
  const read = await $.tool.call({ tool: 'Read', file_path: '/y' })
  expect(read.deny).toBeUndefined()

  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' } as any)
  expect(commands.some(c => c.startsWith('/mattpocock-skills:handoff'))).toBe(true)

  // only once per window
  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' } as any)
  expect(commands.filter(c => c.startsWith('/mattpocock-skills:handoff')).length).toBe(1)
})

test('at 97% only handoff tools run', async ($, on) => {
  const pct = { now: 98 }
  engine(on, pct)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/x' })
  const edit = await $.tool.call({ tool: 'Edit', file_path: '/a', old_string: 'a', new_string: 'b' } as any)
  expect(edit.deny).toMatch(/only the handoff/i)
  const write = await $.tool.call({ tool: 'Write', file_path: '/tmp/h.md', content: 'x' } as any)
  expect(write.deny).toBeUndefined()
  const echo = await $.tool.call({ tool: 'Bash', command: 'echo $TMPDIR' } as any)
  expect(echo.deny).toBeUndefined()
  const rm = await $.tool.call({ tool: 'Bash', command: 'npm test' } as any)
  expect(rm.deny).toBeDefined()
})

test('context past 85% runs the handoff skill, never /compact', async ($, on) => {
  const { commands } = engine(on, { now: 10 }, { now: 90 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' } as any)
  expect(commands.length).toBe(1)
  expect(commands[0]).toMatch(/^\/mattpocock-skills:handoff Context at 90%/)
})

test('the band shows the limits on every surface', async ($, on) => {
  const pct = { now: 88 }
  engine(on, pct)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/x' })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({
      plugin: 'workbench',
      surface,
      component: 'AbovePrompt',
      props: { hasSurvey: false, bodyColumns: 80 },
    } as any)
    if (surface === 'desktop') {
      const art = await ui.find({ type: 'Svg' })
      expect(JSON.stringify(art)).toMatch(/5-Hour Limit 88% · Resets/)
    } else {
      expect((await ui.find({ type: 'Text', text: /5-Hour Limit .*88%/ }))?.text).toMatch(/Resets/)
    }
    await ui.unmount()
  }
})

test("a subagent's card shows what it is doing", async ($, on) => {
  const clock = mock.clock(on)
  const agent = { id: 'a1', kind: 'local_agent', description: 'Rebuild Goals', type: 'general-purpose', status: 'running', model: 'claude-sonnet-5-5', tokenCount: 1000, startTime: 0 }
  engine(on, { now: 10 }, { now: 10 }, [agent], true)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/repo/Goals/GoalsView.swift', agentId: 'a1' } as any)
  await $.session.append({ agentId: 'a1', message: { type: 'assistant', role: 'assistant', content: [{ type: 'text', text: 'Wiring up the progress ring' }] } } as any)
  await clock.advance(2000)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ plugin: 'workbench', surface, component: 'Pane', requestId: 'workbench-agents', props: { bodyColumns: 80 } } as any)
    const drawn = surface === 'desktop' ? JSON.stringify(await ui.find({ type: 'Box' })) : JSON.stringify(await ui.find({ type: 'Text', text: /GoalsView/ }))
    expect(drawn).toMatch(/GoalsView\.swift/)
    await ui.unmount()
  }
})

test('the main task list and a subagent summary show as stages', async ($, on) => {
  const clock = mock.clock(on)
  const agent = { id: 'a1', kind: 'local_agent', description: 'Rebuild Goals', type: 'general-purpose', status: 'running', model: 'claude-sonnet-5-5', tokenCount: 1000, startTime: 0 }
  engine(on, { now: 10 }, { now: 10 }, [agent], true)
  on('model.complete', () => ({ value: { isAnswered: true, text: 'done|Read the screens\nnow|Rebuild the ring\nnext|Run the build' } }) as any)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', intro: 'Swapping the log', items: [{ content: 'Add summaries', status: 'in_progress' }, { content: 'Install it', status: 'pending' }] } as any)
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true } as any)
  await $.tool.call({ tool: 'Read', file_path: '/a', agentId: 'a1' } as any)
  await $.tool.call({ tool: 'Read', file_path: '/b', agentId: 'a1' } as any)
  await clock.advance(2000)
  const ui = await $.ui.mount({ plugin: 'workbench', surface: 'desktop', component: 'Pane', requestId: 'workbench-agents', props: { bodyColumns: 80 } } as any)
  const drawn = JSON.stringify(await ui.find({ type: 'Box' }))
  expect(drawn).toMatch(/Add summaries: done, Install it: now/)
  expect(drawn).toMatch(/Rebuild the ring/)
  await ui.unmount()
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' } as any)
  const after = await $.ui.mount({ plugin: 'workbench', surface: 'desktop', component: 'Pane', requestId: 'workbench-agents', props: { bodyColumns: 80 } } as any)
  expect(JSON.stringify(await after.find({ type: 'Box' }))).toMatch(/Add summaries: done, Install it: done/)
  await after.unmount()
})

test('the spinner turns only while its agent is working', () => {
  const stages = [{ title: 'Add it', state: 'now' as const }]
  const act = { steps: [], count: 0, note: '', stages }
  const agent = { id: 'a1', label: 'x', type: 't', model: 'sonnet', tokens: 0, startTime: 0, hasNoModel: false }
  const draw = (main: string, status: string) =>
    drawMainBody({ main: { status: main, model: 'opus' }, activity: { main: act }, limits: [], warn: 85, stop: 92 }, 500).source +
    drawPane({ agents: [{ ...agent, status }], activity: { a1: act }, now: 0 }, 500).source
  const spins = (svg: string) => svg.split('<animateTransform').length - 1
  expect(spins(draw('busy', 'running'))).toBe(2)
  expect(spins(draw('idle', 'failed'))).toBe(0)
})

test('the Handoff button in the pane runs the handoff skill', async ($, on) => {
  const { commands } = engine(on, { now: 10 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ plugin: 'workbench', surface, component: 'Pane', requestId: 'workbench-agents', props: { bodyColumns: 80 } } as any)
    await ui.press({ key: 'handoff' })
    await ui.unmount()
  }
  expect(commands.filter(c => c.startsWith('/mattpocock-skills:handoff Paused by hand')).length).toBe(2)
})
