export type Limit = { kind: string; percent: number; resetsAt?: string }
export type AgentRow = {
  id: string
  label: string
  type: string
  status: string
  model: string
  tokens: number
  usd?: number
  startTime: number
  hasNoModel: boolean
}
export type Step = { id: string; tool: string; detail: string; state: 'run' | 'ok' | 'fail' }
// What one subagent has been doing: its latest tool calls, and the last thing it wrote.
export type Stage = { title: string; state: 'done' | 'now' | 'todo' }
export type Activity = { steps: Step[]; count: number; note: string; stages?: Stage[] }
export type MainRow = { status: string; model: string; contextPercent?: number; usd?: number }
export type LoopInfo = { name: string; lane: string; phase: string; need?: string }
export type TurnCost = { usd: number; parts: [string, number][] }
export type Handoff = { reason: string; firedFor: string; isSent: boolean }

declare module 'claude-code' {
  interface PluginState {
    workbench: {
      limits: Limit[]
      agents: AgentRow[]
      main: MainRow | null
      activity: Record<string, Activity>
      loop: LoopInfo | null
      turnCost: TurnCost | null
      suggest: string | null
      handoff: Handoff | null
    }
  }
}
