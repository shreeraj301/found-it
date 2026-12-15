import type { Posting, Report, Workspace } from './model'

export const rates: Readonly<Record<string,number>>
export function inspect(data: Workspace): Report
export function monthIndex(date: string): number
export function monthStr(index: number): string
export function keyOf(row: Posting): string
export function stamp(row: Posting): string
export function pay(row: Posting): string
