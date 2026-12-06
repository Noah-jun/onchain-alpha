import type { HistoryPoint } from '@/domain/types'

export const CHART_INTERVALS = ['15m', '1h', '4h', '1d'] as const
export type ChartInterval = (typeof CHART_INTERVALS)[number]

export function isChartInterval(value: string): value is ChartInterval {
  return (CHART_INTERVALS as readonly string[]).includes(value)
}

export function spotUnified(symbol: string): string | null {
  const base = symbol.endsWith('USDT') ? symbol.slice(0, -4) : symbol
  if (!/^[A-Z0-9]{2,20}$/.test(base)) return null
  return `${base}/USDT`
}

export function swapUnified(symbol: string): string | null {
  const base = symbol.endsWith('USDT') ? symbol.slice(0, -4) : symbol
  if (!/^[A-Z0-9]{2,20}$/.test(base)) return null
  return `${base}/USDT:USDT`
}

/** Linear USDT perp only. Dated futures such as BTC/USDT:USDT-251226 are rejected. */
export function pairFromUnified(symbol: string): string | null {
  const match = symbol.toUpperCase().match(/^([A-Z0-9]+)\/USDT(?::USDT)?$/)
  if (!match) return null
  return `${match[1]}USDT`
}

export function fundingPercent(rate: number | undefined | null): number | null {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return null
  return Number((rate * 100).toFixed(4))
}

export function historyFromOhlcv(rows: ReadonlyArray<ReadonlyArray<number | undefined>>): HistoryPoint[] {
  const points: HistoryPoint[] = []
  for (const row of rows) {
    const time = row[0]
    const open = row[1]
    const high = row[2]
    const low = row[3]
    const close = row[4]
    const volume = row[5]
    if (typeof time !== 'number' || !Number.isFinite(time)) continue
    if (typeof close !== 'number' || !Number.isFinite(close)) continue
    points.push({
      t: new Date(time).toISOString(),
      price: close,
      open: numberOrUndefined(open),
      high: numberOrUndefined(high),
      low: numberOrUndefined(low),
      close,
      volume: numberOrUndefined(volume),
    })
  }
  points.sort((a, b) => a.t.localeCompare(b.t))
  const deduped: HistoryPoint[] = []
  for (const point of points) {
    const previous = deduped[deduped.length - 1]
    if (previous && previous.t === point.t) deduped[deduped.length - 1] = point
    else deduped.push(point)
  }
  return deduped
}

/** Group already-sorted bars into N-hour buckets. Used when an exchange has no native 4h candle. */
export function aggregateHours(points: HistoryPoint[], hours: number): HistoryPoint[] {
  if (hours <= 1) return points
  const size = hours * 3_600_000
  const buckets = new Map<number, HistoryPoint[]>()
  for (const point of points) {
    const ms = new Date(point.t).getTime()
    if (!Number.isFinite(ms)) continue
    const key = Math.floor(ms / size) * size
    const list = buckets.get(key) ?? []
    list.push(point)
    buckets.set(key, list)
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([key, rows]) => {
    const open = rows[0].open ?? rows[0].price
    const close = rows[rows.length - 1].close ?? rows[rows.length - 1].price
    const high = Math.max(...rows.map((row) => row.high ?? row.price))
    const low = Math.min(...rows.map((row) => row.low ?? row.price))
    const volume = rows.reduce((sum, row) => sum + (row.volume ?? 0), 0)
    return {
      t: new Date(key).toISOString(),
      price: close,
      open,
      high,
      low,
      close,
      volume: volume || undefined,
    }
  })
}

function numberOrUndefined(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}
