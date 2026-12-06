import ccxt, { type Exchange, type FundingRate as CcxtFundingRate } from 'ccxt'
import type { BookLevel, FundingRate, HistoryPoint } from '@/domain/types'
import { cached } from '@/research/http'
import {
  type ChartInterval,
  fundingPercent,
  historyFromOhlcv,
  pairFromUnified,
  spotUnified,
  swapUnified,
} from '@/research/marketSymbols'
import { liveProvenance } from '@/research/provenance'

const TTL = 45_000
const BOOK_TTL = 15_000

interface Venue {
  id: keyof typeof ccxt & string
  label: string
  url: string
}

const SPOT: Venue[] = [
  { id: 'okx', label: 'OKX', url: 'https://www.okx.com' },
  { id: 'bitget', label: 'Bitget', url: 'https://www.bitget.com' },
  { id: 'gate', label: 'Gate', url: 'https://www.gate.io' },
  { id: 'binance', label: 'Binance', url: 'https://www.binance.com' },
  { id: 'bybit', label: 'Bybit', url: 'https://www.bybit.com' },
]

const SWAP: Venue[] = [
  { id: 'okx', label: 'OKX', url: 'https://www.okx.com' },
  { id: 'bitget', label: 'Bitget', url: 'https://www.bitget.com' },
  { id: 'gate', label: 'Gate', url: 'https://www.gate.io' },
  { id: 'binanceusdm', label: 'Binance', url: 'https://www.binance.com' },
  { id: 'bybit', label: 'Bybit', url: 'https://www.bybit.com' },
]

export interface CcxtQuote {
  price: number
  change24h: number | null
  history: HistoryPoint[]
  source: string
  sourceUrl: string
  updatedAt: string
}

export interface CcxtBook {
  exchange: string
  sourceUrl: string
  bids: BookLevel[]
  asks: BookLevel[]
  updatedAt: string | null
}

export interface CcxtCandlePair {
  exchange: string
  closed: { t: number; open: number; close: number; volume: number }
  previous: { t: number; open: number; close: number; volume: number } | null
}

const clients = new Map<string, Promise<Exchange>>()

function shortError(error: unknown): string {
  const text = error instanceof Error ? error.message : '请求失败'
  return text.split('\n')[0].replace(/\s+/g, ' ').slice(0, 140)
}

function client(id: string, type: 'spot' | 'swap'): Promise<Exchange> {
  const key = `${id}:${type}`
  const existing = clients.get(key)
  if (existing) return existing
  const pending = (async () => {
    const ExchangeCtor = ccxt[id as keyof typeof ccxt]
    if (typeof ExchangeCtor !== 'function') throw new Error(`CCXT 没有 ${id}`)
    const exchange = new (ExchangeCtor as unknown as new (options: ConstructorParameters<typeof ccxt.okx>[0]) => Exchange)({
      enableRateLimit: true,
      timeout: 12_000,
      options: {
        defaultType: type === 'swap' ? 'swap' : 'spot',
        fetchMarkets: [type === 'swap' ? 'swap' : 'spot'],
      },
    })
    try {
      await exchange.loadMarkets()
      return exchange
    } catch (error) {
      clients.delete(key)
      throw error
    }
  })()
  clients.set(key, pending)
  return pending
}

export async function ccxtQuote(symbol: string, kind: 'spot' | 'perp'): Promise<CcxtQuote | null> {
  const unified = kind === 'perp' ? swapUnified(symbol.endsWith('USDT') ? symbol : `${symbol}USDT`) : spotUnified(symbol)
  if (!unified) return null
  const venues = kind === 'perp' ? SWAP : SPOT
  for (const venue of venues) {
    try {
      const row = await cached(`ccxt-quote:${venue.id}:${unified}`, TTL, () => fetchQuote(venue, kind === 'perp' ? 'swap' : 'spot', unified))
      if (row) return row
    } catch {
      continue
    }
  }
  return null
}

async function fetchQuote(venue: Venue, type: 'spot' | 'swap', unified: string): Promise<CcxtQuote | null> {
  const exchange = await client(venue.id, type)
  const ticker = await exchange.fetchTicker(unified)
  const price = typeof ticker.last === 'number' ? ticker.last : ticker.close
  if (typeof price !== 'number' || !Number.isFinite(price)) return null
  const change = typeof ticker.percentage === 'number' && Number.isFinite(ticker.percentage)
    ? ticker.percentage
    : changeFromOpen(price, ticker.open)
  let history: HistoryPoint[] = []
  try {
    const rows = await exchange.fetchOHLCV(unified, '1h', undefined, 24)
    history = historyFromOhlcv(rows)
  } catch {
    history = []
  }
  return {
    price,
    change24h: change,
    history,
    source: `CCXT · ${venue.label}`,
    sourceUrl: venue.url,
    updatedAt: ticker.datetime || new Date().toISOString(),
  }
}

export async function ccxtKlines(symbol: string, kind: 'spot' | 'perp', interval: ChartInterval, limit = 160): Promise<CcxtQuote | null> {
  const unified = kind === 'perp' ? swapUnified(symbol.endsWith('USDT') ? symbol : `${symbol}USDT`) : spotUnified(symbol)
  if (!unified) return null
  const venues = kind === 'perp' ? SWAP : SPOT
  for (const venue of venues) {
    try {
      const row = await cached(`ccxt-ohlcv:${venue.id}:${unified}:${interval}`, TTL, async () => {
        const exchange = await client(venue.id, kind === 'perp' ? 'swap' : 'spot')
        const rows = await exchange.fetchOHLCV(unified, interval, undefined, limit)
        const history = historyFromOhlcv(rows)
        if (history.length < 2) return null
        const last = history[history.length - 1]
        return {
          price: last.price,
          change24h: null,
          history,
          source: `CCXT · ${venue.label}`,
          sourceUrl: venue.url,
          updatedAt: last.t,
        } satisfies CcxtQuote
      })
      if (row) return row
    } catch {
      continue
    }
  }
  return null
}

export async function ccxtOrderBook(symbol: string, kind: 'spot' | 'perp'): Promise<CcxtBook | null> {
  const unified = kind === 'perp' ? swapUnified(symbol.endsWith('USDT') ? symbol : `${symbol}USDT`) : spotUnified(symbol)
  if (!unified) return null
  const venues = kind === 'perp' ? SWAP : SPOT
  for (const venue of venues) {
    try {
      const book = await cached(`ccxt-book:${venue.id}:${unified}`, BOOK_TTL, async () => {
        const exchange = await client(venue.id, kind === 'perp' ? 'swap' : 'spot')
        const raw = await exchange.fetchOrderBook(unified, 10)
        const bids = levels(raw.bids).slice(0, 8)
        const asks = levels(raw.asks).slice(0, 8)
        if (!bids.length && !asks.length) return null
        return {
          exchange: venue.label,
          sourceUrl: venue.url,
          bids,
          asks,
          updatedAt: raw.datetime || null,
        } satisfies CcxtBook
      })
      if (book) return book
    } catch {
      continue
    }
  }
  return null
}

export async function ccxtFunding(): Promise<FundingRate[]> {
  // Gate, Binance and Bybit stay on the one-call public REST adapters.
  // CCXT has to load the whole market list first, and those three are often slow or blocked.
  const venues = SWAP.filter((venue) => venue.id === 'okx' || venue.id === 'bitget')
  const settled = await Promise.allSettled(venues.map((venue) => cached(`ccxt-funding:${venue.id}`, TTL, () => venueFunding(venue))))
  return settled.flatMap((item) => item.status === 'fulfilled' ? item.value : [])
}

async function venueFunding(venue: Venue): Promise<FundingRate[]> {
  const exchange = await client(venue.id, 'swap')
  if (!exchange.has['fetchFundingRates']) return []
  let table: Record<string, CcxtFundingRate> = {}
  try {
    table = await exchange.fetchFundingRates()
  } catch (error) {
    throw new Error(`${venue.label} ${shortError(error)}`)
  }
  const rates: FundingRate[] = []
  for (const row of Object.values(table)) {
    if (!row?.symbol) continue
    const pair = pairFromUnified(row.symbol)
    const ratePct = fundingPercent(row.fundingRate)
    if (!pair || ratePct == null) continue
    const mark = typeof row.markPrice === 'number' && Number.isFinite(row.markPrice) ? row.markPrice : null
    rates.push(toRate(venue.label, pair, ratePct, periodOf(row), mark, venue.url))
  }
  if (!rates.length) throw new Error(`${venue.label} 没有返回 USDT 资金费率`)
  return rates
}

export async function ccxt5m(id: string, label: string, symbol: string): Promise<CcxtCandlePair | null> {
  const unified = swapUnified(symbol)
  if (!unified) return null
  const rows = await cached(`ccxt-5m:${id}:${unified}`, 20_000, async () => {
    const exchange = await client(id, 'swap')
    return exchange.fetchOHLCV(unified, '5m', undefined, 4)
  })
  const candles = rows.flatMap((row) => {
    const openTime = row[0]
    const open = row[1]
    const close = row[4]
    const volume = row[5]
    if (typeof openTime !== 'number' || typeof open !== 'number' || typeof close !== 'number') return []
    if (!Number.isFinite(open) || open <= 0 || !Number.isFinite(close)) return []
    return [{
      t: openTime + 5 * 60 * 1000,
      open,
      close,
      volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
    }]
  }).filter((row) => row.t <= Date.now()).sort((a, b) => a.t - b.t)
  if (!candles.length) return null
  return {
    exchange: label,
    closed: candles[candles.length - 1],
    previous: candles.length > 1 ? candles[candles.length - 2] : null,
  }
}

function toRate(exchange: string, pair: string, ratePct: number, period: string, markPrice: number | null, sourceUrl: string): FundingRate {
  return {
    id: `${exchange}-${pair}`.toLowerCase().replace(/[^a-z0-9-]/g, ''),
    pair,
    base: pair.replace(/USDT$/, ''),
    exchange,
    ratePct,
    period,
    markPrice,
    updatedAt: new Date().toISOString(),
    provenance: liveProvenance(exchange, new Date().toISOString(), 'CCXT 公开资金费率，无需交易所密钥', sourceUrl),
  }
}

function periodOf(row: CcxtFundingRate): string {
  if (row.interval && /^\d+h$/.test(row.interval)) return row.interval
  const start = row.fundingTimestamp
  const next = row.nextFundingTimestamp
  if (typeof start === 'number' && typeof next === 'number' && next > start) {
    const hours = Math.round((next - start) / 3_600_000)
    if (hours > 0 && hours <= 24) return `${hours}h`
  }
  return '未知'
}

function levels(rows: Array<Array<number | undefined> | undefined> | undefined): BookLevel[] {
  return (rows || []).flatMap((row) => {
    const price = Number(row?.[0])
    const amount = Number(row?.[1])
    if (!Number.isFinite(price) || !Number.isFinite(amount)) return []
    return [{ price, amount }]
  })
}

function changeFromOpen(price: number, open: number | undefined): number | null {
  if (typeof open !== 'number' || !Number.isFinite(open) || open === 0) return null
  return ((price - open) / open) * 100
}
