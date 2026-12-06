import type { OrderBookSnapshot, Provenance, Quote } from '@/domain/types'
import { DEMO_QUOTES } from '@/research/demo/catalog'
import { demoAllowed, normalizeSymbol } from '@/research/env'
import { type ChartInterval } from '@/research/marketSymbols'
import { demoProvenance, failedLiveProvenance } from '@/research/provenance'
import { loadLiveBook, loadLiveKlines, loadLiveQuotes } from '@/research/publicMarkets'

export async function loadQuotes(symbols: string[]): Promise<{ quotes: Quote[]; provenance: Provenance; error: string | null }> {
  const unique = [...new Set(symbols.map(normalizeSymbol).filter(Boolean))]
  if (demoAllowed()) {
    return {
      quotes: unique.map((symbol) => DEMO_QUOTES.find((quote) => quote.symbol === symbol) ?? blank(symbol)),
      provenance: demoProvenance('演示快照 · 行情', 'RESEARCH_ALLOW_DEMO=1，这是显式打开的演示快照，不是实时行情。'),
      error: null,
    }
  }
  return loadLiveQuotes(unique)
}

export async function loadKlines(symbol: string, interval: ChartInterval): Promise<{ points: Quote['history']; provenance: Provenance; error: string | null }> {
  const normalized = normalizeSymbol(symbol)
  if (demoAllowed()) {
    const quote = DEMO_QUOTES.find((item) => item.symbol === normalized)
    return {
      points: quote?.history ?? [],
      provenance: quote?.provenance ?? demoProvenance('演示 K 线', '演示目录没有这个代码的历史，不会改用实时 K 线顶替。'),
      error: quote?.history.length ? null : '暂无历史序列',
    }
  }
  if (!normalized) {
    return { points: [], provenance: failedLiveProvenance('K 线', '没有这个代码'), error: '暂无历史序列' }
  }
  return loadLiveKlines(normalized, interval)
}

export async function loadBook(symbol: string): Promise<{ book: OrderBookSnapshot | null; provenance: Provenance; error: string | null }> {
  const normalized = normalizeSymbol(symbol)
  if (demoAllowed()) {
    return {
      book: null,
      provenance: demoProvenance('演示订单簿', '演示快照没有订单簿，不会用假盘口填充。'),
      error: '暂无数据',
    }
  }
  if (!normalized) {
    return { book: null, provenance: failedLiveProvenance('订单簿', '没有这个代码'), error: '暂无数据' }
  }
  return loadLiveBook(normalized)
}

function blank(symbol: string): Quote {
  return {
    symbol,
    name: symbol,
    assetClass: symbol.endsWith('USDT') ? 'perp' : 'crypto',
    price: null,
    change24h: null,
    currency: 'USD',
    history: [],
    provenance: { ...demoProvenance('演示行情目录', '演示目录中没有该代码'), freshness: 'missing' },
  }
}
