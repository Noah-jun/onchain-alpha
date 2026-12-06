'use client'

import { useEffect, useRef, useState } from 'react'
import type { BookLevel, HistoryPoint, OrderBookSnapshot, Provenance } from '@/domain/types'
import { formatShanghai, formatUsd } from '@/domain/format'
import { CHART_INTERVALS, type ChartInterval } from '@/research/marketSymbols'
import { EmptyBlock, ErrorBlock, PriceChart, useResearch } from '@/components/terminal/ui'

const INTERVAL_LABEL: Record<ChartInterval, string> = {
  '15m': '15 分钟',
  '1h': '1 小时',
  '4h': '4 小时',
  '1d': '日线',
}

interface KlinePayload {
  symbol: string
  interval: string
  points: HistoryPoint[]
  provenance: Provenance
  error: string | null
}

interface BookPayload {
  symbol: string
  book: OrderBookSnapshot | null
  provenance: Provenance
  error: string | null
}

export function CandleChart({ symbol }: { symbol: string }) {
  const [interval, setInterval] = useState<ChartInterval>('1h')
  const state = useResearch<KlinePayload>(symbol ? `/api/research/market/${encodeURIComponent(symbol)}/klines?interval=${interval}` : null)
  const matches = state.data?.interval === interval
  const points = matches ? state.data?.points ?? [] : []
  const provenance = matches ? state.data?.provenance : null
  return (
    <section className="rounded-lg border border-[#e7e7e4] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">K 线</h2>
        <div className="flex flex-wrap gap-2">
          {CHART_INTERVALS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={interval === item}
              className={`rounded-full px-3 py-1 text-xs ${interval === item ? 'bg-neutral-950 text-white' : 'bg-[#f3f3f1] text-neutral-700'}`}
              onClick={() => setInterval(item)}
            >
              {INTERVAL_LABEL[item]}
            </button>
          ))}
        </div>
      </div>
      {state.loading && !matches ? <p className="mt-4 text-sm text-neutral-500">正在拉取公开 K 线…</p> : null}
      {state.error && !matches ? <ErrorBlock message={state.error} onRetry={state.reload} /> : null}
      {matches && points.length < 2 ? (
        <div className="mt-4">
          <EmptyBlock title="暂无历史序列" detail={state.data?.error || provenance?.note || '公开接口没有返回可画的 K 线。'} />
        </div>
      ) : null}
      {points.length >= 2 ? <ChartCanvas points={points} /> : null}
      {provenance ? (
        <p className="mt-3 text-xs leading-5 text-neutral-500">
          {provenance.source} · {provenance.note} · 更新 {formatShanghai(provenance.updatedAt)}
        </p>
      ) : null}
    </section>
  )
}

export function OrderBookPanel({ symbol }: { symbol: string }) {
  const state = useResearch<BookPayload>(symbol ? `/api/research/market/${encodeURIComponent(symbol)}/book` : null)
  const book = state.data?.book
  const bid = book?.bids[0]?.price
  const ask = book?.asks[0]?.price
  const spread = typeof bid === 'number' && typeof ask === 'number' ? ask - bid : null
  return (
    <section className="rounded-lg border border-[#e7e7e4] bg-white p-4">
      <h2 className="text-sm font-semibold">订单簿</h2>
      <p className="mt-2 text-xs leading-5 text-neutral-500">公开盘口快照，不是成交，也不是下单。传统资产没有加密交易所订单簿。</p>
      {state.loading && !state.data ? <p className="mt-4 text-sm text-neutral-500">正在拉取订单簿…</p> : null}
      {state.error && !state.data ? <ErrorBlock message={state.error} onRetry={state.reload} /> : null}
      {state.data && !book ? <div className="mt-4"><EmptyBlock title="暂无数据" detail={state.data.provenance.note || state.data.error || '没有公开订单簿。'} /></div> : null}
      {book ? (
        <div className="mt-4">
          <p className="text-xs text-neutral-500">
            {book.exchange} · 最优买 {formatUsd(bid ?? null)} · 最优卖 {formatUsd(ask ?? null)} · 价差 {spread == null ? '暂无数据' : formatUsd(spread)} · 更新 {formatShanghai(book.updatedAt)}
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <LevelTable title="买盘" levels={book.bids} />
            <LevelTable title="卖盘" levels={book.asks} />
          </div>
        </div>
      ) : null}
    </section>
  )
}

function LevelTable({ title, levels }: { title: string; levels: BookLevel[] }) {
  return (
    <div className="overflow-x-auto">
      <h3 className="text-xs text-neutral-500">{title}</h3>
      <table className="mt-1 min-w-full text-left text-sm">
        <thead className="text-xs text-neutral-500">
          <tr>
            <th className="py-1 font-medium">价格</th>
            <th className="py-1 font-medium">数量</th>
          </tr>
        </thead>
        <tbody>
          {levels.length ? levels.map((level) => (
            <tr key={`${title}-${level.price}-${level.amount}`} className="border-t border-[#e7e7e4]">
              <td className="num py-1.5">{formatUsd(level.price)}</td>
              <td className="num py-1.5">{formatBookSize(level.amount)}</td>
            </tr>
          )) : (
            <tr><td className="py-3 text-neutral-500" colSpan={2}>暂无数据</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function ChartCanvas({ points }: { points: HistoryPoint[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    let removed = false
    let chart: { remove: () => void } | null = null
    void import('lightweight-charts').then(({ CandlestickSeries, ColorType, LineSeries, createChart }) => {
      if (removed || !ref.current) return
      const instance = createChart(ref.current, {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: '#ffffff' },
          textColor: '#525252',
          fontFamily: "'Inter', 'Noto Sans SC', system-ui, sans-serif",
          attributionLogo: false,
        },
        grid: {
          vertLines: { color: '#f3f3f1' },
          horzLines: { color: '#f3f3f1' },
        },
        rightPriceScale: { borderColor: '#e7e7e4' },
        timeScale: { borderColor: '#e7e7e4', timeVisible: true, secondsVisible: false },
        crosshair: {
          vertLine: { color: '#a3a3a3', labelBackgroundColor: '#171717' },
          horzLine: { color: '#a3a3a3', labelBackgroundColor: '#171717' },
        },
      })
      const rows = dedupe(points)
      const ohlc = rows.every((point) => point.open != null && point.high != null && point.low != null && point.close != null)
      if (ohlc) {
        const series = instance.addSeries(CandlestickSeries, {
          upColor: '#10B981',
          downColor: '#EF4444',
          borderUpColor: '#10B981',
          borderDownColor: '#EF4444',
          wickUpColor: '#10B981',
          wickDownColor: '#EF4444',
        })
        series.setData(rows.map((point) => ({
          time: Math.floor(new Date(point.t).getTime() / 1000) as import('lightweight-charts').UTCTimestamp,
          open: point.open as number,
          high: point.high as number,
          low: point.low as number,
          close: point.close as number,
        })))
      } else {
        const series = instance.addSeries(LineSeries, { color: '#171717', lineWidth: 2 })
        series.setData(rows.map((point) => ({
          time: Math.floor(new Date(point.t).getTime() / 1000) as import('lightweight-charts').UTCTimestamp,
          value: point.price,
        })))
      }
      instance.timeScale().fitContent()
      chart = instance
    }).catch(() => {
      if (!removed) setFailed(true)
    })
    return () => {
      removed = true
      chart?.remove()
    }
  }, [points])
  if (failed) return <div className="mt-4"><PriceChart points={points} /></div>
  return <div ref={ref} className="mt-4 h-80 w-full" />
}

function formatBookSize(value: number): string {
  if (!Number.isFinite(value)) return '暂无数据'
  const digits = Math.abs(value) >= 1 ? 4 : 8
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}

function dedupe(points: HistoryPoint[]): HistoryPoint[] {
  const sorted = [...points].sort((a, b) => new Date(a.t).getTime() - new Date(b.t).getTime())
  const rows: HistoryPoint[] = []
  for (const point of sorted) {
    const time = new Date(point.t).getTime()
    if (!Number.isFinite(time)) continue
    const previous = rows[rows.length - 1]
    if (previous && new Date(previous.t).getTime() === time) rows[rows.length - 1] = point
    else rows.push(point)
  }
  return rows
}
