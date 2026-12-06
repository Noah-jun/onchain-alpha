import type { Provenance } from '../domain/types'
import { composeBriefing, deliveryStatus } from './briefing'

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message)
}

const live: Provenance = {
  source: 'CCXT · OKX',
  sourceUrl: 'https://www.okx.com',
  fetchedAt: '2026-12-06T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
  freshness: 'fresh',
  mode: 'live',
  note: '公开',
}

const missing: Provenance = { ...live, source: '公开行情', updatedAt: null, freshness: 'missing', note: '没有报价' }

const briefing = composeBriefing({
  generatedAt: '2026-12-06T12:00:00.000Z',
  quotes: [
    { symbol: 'BTC', name: '比特币', assetClass: 'crypto', price: 100, change24h: 1, currency: 'USD', history: [], provenance: live },
    { symbol: 'ETH', name: '以太坊', assetClass: 'crypto', price: null, change24h: null, currency: 'USD', history: [], provenance: missing },
  ],
  quotesProvenance: live,
  news: [],
  newsNotice: '未配置。请在设置页保存 NEWSLIQUID_API_TOKEN，或在服务端环境变量中设置。',
  rates: [],
  fundingProvenance: { ...missing, mode: 'live', note: '资金费率暂时不可用' },
  flows: [],
  flowProvenance: { ...missing, mode: 'unconfigured', note: '未配置。' },
  anomalies: [],
  scans: [],
  webhookSet: false,
})

const market = briefing.sections.find((section) => section.id === 'market')
assert(market?.items[0]?.text.includes('$100'), 'live price is kept')
assert(market?.items[0]?.source === 'CCXT · OKX', 'price cites its source')
assert(market?.items[1]?.text.includes('暂无价格'), 'missing price is not filled')
assert(!JSON.stringify(market).includes('67240'), 'no demo price is substituted')
const news = briefing.sections.find((section) => section.id === 'news')
assert(news?.notice?.includes('未配置'), 'unconfigured news stays unconfigured')
const flows = briefing.sections.find((section) => section.id === 'flows')
assert(flows?.notice === '未配置。', 'unconfigured flows stay unconfigured')
assert(deliveryStatus(false).state === 'unconfigured', 'push stays unconfigured without a webhook')
assert(!deliveryStatus(true).note.includes('http'), 'configured push does not echo the webhook')

console.log('briefing ok')
