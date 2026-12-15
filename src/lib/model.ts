import type { Txn } from "./detect"

export interface Posting extends Txn {
  source?: string
  batch?: string
  postingId?: string
  identity?: string
}

export type PlanFields = {
  name: string
  category?: string
  notes?: string
  logo?: string
}
export type Pricing = {
  amount: number
  monthly: number
  cadence: string
  nextDate: string
}
export type Step = { v: number; date: string; count: number; row: Posting }
export interface Service extends PlanFields, Pricing {
  id: string
  manual?: boolean
  sample?: boolean
  archived?: boolean
  anchor?: string
  charges: Posting[]
  base?: Posting[]
  steps?: Step[]
  last?: Posting
  previousAmount?: number
  priceIncrease?: boolean
  changedOn?: string
}
export interface Detected extends Service {
  base: Posting[]
  steps: Step[]
  last: Posting
  extra: Posting[]
  confidence: number
  ambiguous: boolean
}
export interface Trial {
  id: string
  name: string
  date: string
  amount: number
  annual: boolean
  deadline: string
}
export type PlanOptions = {
  method: string
  payer: string
  logo: string
  monthly: string | number
  annual: string | number
  expected: string | number
  received: string | number
}
export type Batch = {
  id: string
  source: string
  file: string
  date: string
  count: number
  skipped: number
}
export interface Workspace {
  txns: Posting[]
  status: Record<string, string>
  currency?: string
  asof?: string
  manual?: Service[]
  meta?: Record<string, Partial<PlanFields>>
  options?: Record<string, PlanOptions>
  recentLogos?: string[]
  imports?: Batch[]
  importedAt?: string
  flags?: Record<string, string>
  changes?: string[]
  cancelledAt?: Record<string, string>
  actions?: Record<string, { date: string; st: string }[]>
  splits?: Record<string, boolean>
  aliases?: Record<string, string>
  decisions?: Record<string, string>
  limits?: Record<string, string | number>
  trials?: Trial[]
  lead?: number
  idle?: number
  claims?: Record<string, { amount: number; due: string }>
  sample?: boolean
  scenario?: number
  stage?: string
}
export interface Imported extends Workspace {
  currency: string
  asof: string
  changes: string[]
  imports: Batch[]
}

type Evidence = {
  key: string
  id: string
  title: string
  name: string
  level: number
  sub: string
  rows: Posting[]
  decision?: string
  gaps?: string[]
  value?: number
}
export type Refund = Evidence & {
  type: "Refund"
  due?: string
  expected: number
  received: number
  value: number
}
export type PriceChange = Evidence & {
  type: "Price history"
  s: Detected
  delta: number
  value: number
}
export type Finding = Refund | PriceChange | Evidence & ({
  type: "Possible duplicate"
  s: Detected
  duos: [Posting, Posting][]
} | { type: "Unknown"; s: Pick<Detected, "id" | "name" | "ambiguous"> } | {
  type: "New amount" | "Exchange rates" | "Schedule" | "Billing gap" | "Usage" | "After cancellation"
  s: Detected
} | { type: "Overlap" | "Coverage" | "Credit" })
export type Report = {
  services: Detected[]
  findings: Finding[]
  refunds: Refund[]
  credits: Posting[]
  covered: Map<string, {
    name: string
    rows: Posting[]
    ms: Set<string>
    gaps: string[]
  }>
}
