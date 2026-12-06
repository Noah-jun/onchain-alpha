import { aggregateHours, changeFromHistory, fundingPercent, historyFromOhlcv, pairFromUnified, resolveChange24h, spotUnified, swapUnified } from './marketSymbols'

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message)
}

assert(spotUnified('BTC') === 'BTC/USDT', 'spot symbol')
assert(swapUnified('BTCUSDT') === 'BTC/USDT:USDT', 'perp symbol')
assert(pairFromUnified('BTC/USDT:USDT') === 'BTCUSDT', 'linear pair')
assert(pairFromUnified('BTC/USDT:USDT-251226') === null, 'dated future is not a linear pair')
assert(fundingPercent(0.0001) === 0.01, 'funding fraction becomes percent')
assert(fundingPercent(undefined) === null, 'missing funding stays empty')

const history = historyFromOhlcv([
  [2_000, undefined, 3, 1, 2, 4],
  [1_000, 1, 2, 0.5, 1.5, 9],
  [1_000, 1, 2, 0.5, 1.6, 8],
  [3_000, 1, 2, 0.5, Number.NaN, 1],
])
assert(history.length === 2, 'drops a bar without a close and dedupes time')
assert(history[0].price === 1.6 && history[0].t === new Date(1_000).toISOString(), 'keeps the later bar at the same time')
assert(history[1].open === undefined && history[1].close === 2, 'missing open stays absent')

const grouped = aggregateHours([
  { t: '2026-12-06T00:00:00.000Z', price: 1, open: 1, high: 2, low: 1, close: 1.5 },
  { t: '2026-12-06T01:00:00.000Z', price: 2, open: 1.5, high: 3, low: 1.2, close: 2 },
  { t: '2026-12-06T04:00:00.000Z', price: 4, open: 3, high: 4, low: 2.5, close: 4 },
], 4)
assert(grouped.length === 2, 'four-hour buckets')
assert(grouped[0].open === 1 && grouped[0].close === 2 && grouped[0].high === 3 && grouped[0].low === 1, 'bucket uses first open and last close')

const eth = resolveChange24h({ last: 1425.21, open: 1330.0, percentage: 7.16, candlePct: 7.4 })
assert(eth != null && Math.abs(eth - 7.1586) < 0.01, 'ETH uses last against the 24h open, about +7.16%')
const scaled = resolveChange24h({ last: 1425.21, open: 1330.0, percentage: 716, candlePct: 7.2 })
assert(scaled != null && Math.abs(scaled - 7.1586) < 0.01, 'a 100x percentage does not replace the open/last move')
assert(resolveChange24h({ last: 1425.21, open: null, percentage: 716, candlePct: null }) === null, 'an unconfirmed 716% is not a live change')
assert(resolveChange24h({ last: 1425.21, open: 174.66, percentage: 716, candlePct: 7.16 }) === null, 'open and the 24h candle must agree')
const btc = resolveChange24h({ last: 45697.9, open: 43352.7, percentage: 5.41 })
assert(btc != null && Math.abs(btc - 5.41) < 0.05, 'BTC stays a single-digit percent')

const end = Date.parse('2026-12-07T06:00:00.000Z')
const candles = Array.from({ length: 25 }, (_, index) => ({
  t: new Date(end - (24 - index) * 3_600_000).toISOString(),
  price: index === 0 ? 1330 : 1425.21,
}))
const fromCandles = changeFromHistory(candles, 1425.21)
assert(fromCandles != null && Math.abs(fromCandles - 7.1586) < 0.01, '24h candle close is the previous price')

console.log('market symbols ok')
