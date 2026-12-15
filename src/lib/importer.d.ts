export interface ScanPage {
  pg: number
  raw: string
  rows: string[]
  review: number
  opening?: number
}
export function fromScan(raw: string, page: number): ScanPage
export function processFile(
  bytes: Uint8Array,
  password: string,
  progress: (message: string) => void,
  live: { current: boolean },
): Promise<{ csv: string; scans?: ScanPage[] }>
