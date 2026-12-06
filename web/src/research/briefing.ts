import type { DataMode, FundingRate, NewsArticle, Provenance, Quote, VolatilityAlert, WhaleTransfer, MoveScan } from '@/domain/types'
import { RESEARCH_DISCLAIMER, formatFunding, formatShanghai, formatUsd, observationLabel, volStatusLabel } from '@/domain/format'
import { shortTitle } from '@/domain/newsText'

export interface BriefingItem {
  id: string
  text: string
  source: string
  sourceUrl: string | null
  at: string | null
  mode: DataMode
  freshness: Provenance['freshness']
  href: string | null
}

export interface BriefingSection {
  id: string
  title: string
  items: BriefingItem[]
  notice: string | null
}

export interface DailyBriefing {
  title: string
  generatedAt: string
  sections: BriefingSection[]
  disclaimer: string
  delivery: { state: 'unconfigured' | 'configured'; note: string }
}

export function deliveryStatus(webhookSet: boolean): DailyBriefing['delivery'] {
  if (!webhookSet) {
    return {
      state: 'unconfigured',
      note: '未配置 BRIEFING_WEBHOOK_URL。简报只在应用内阅读，不依赖飞书或 Telegram。',
    }
  }
  return {
    state: 'configured',
    note: '已配置 BRIEFING_WEBHOOK_URL。本页不会自动外发。',
  }
}

export function composeBriefing(input: {
  generatedAt: string
  quotes: Quote[]
  quotesProvenance: Provenance
  news: NewsArticle[]
  newsNotice: string | null
  rates: FundingRate[]
  fundingProvenance: Provenance
  flows: WhaleTransfer[]
  flowProvenance: Provenance
  flowNotice?: string | null
  anomalies: VolatilityAlert[]
  scans: MoveScan[]
  webhookSet: boolean
}): DailyBriefing {
  const fundingRanked = [...input.rates].sort((a, b) => Math.abs(b.ratePct) - Math.abs(a.ratePct)).slice(0, 8)
  const sections: BriefingSection[] = [
    {
      id: 'market',
      title: '市场',
      notice: sectionNotice(input.quotesProvenance, input.quotes.filter((quote) => quote.price != null).length),
      items: input.quotes.map((quote) => ({
        id: quote.symbol,
        text: quote.price == null
          ? `${quote.name}（${quote.symbol}）暂无价格。${quote.provenance.note}`
          : `${quote.name}（${quote.symbol}）${formatUsd(quote.price)}，24 小时 ${quote.change24h == null ? '暂无数据' : `${quote.change24h >= 0 ? '+' : ''}${quote.change24h.toFixed(2)}%`}。`,
        source: quote.provenance.source,
        sourceUrl: quote.provenance.sourceUrl,
        at: quote.provenance.updatedAt,
        mode: quote.provenance.mode,
        freshness: quote.provenance.freshness,
        href: `/market/${quote.symbol}`,
      })),
    },
    {
      id: 'news',
      title: '新闻',
      notice: input.news.length ? null : (input.newsNotice || '暂无数据'),
      items: input.news.slice(0, 6).map((article) => ({
        id: article.id,
        text: shortTitle(article.title, article.summary, article.body),
        source: article.provenance.source,
        sourceUrl: article.url,
        at: article.publishedAt,
        mode: article.provenance.mode,
        freshness: article.provenance.freshness,
        href: `/news/${article.id}`,
      })),
    },
    {
      id: 'funding',
      title: '资金费率',
      notice: sectionNotice(input.fundingProvenance, fundingRanked.length),
      items: fundingRanked.map((rate) => ({
        id: rate.id,
        text: `${rate.exchange} ${rate.pair} ${formatFunding(rate.ratePct)}，周期 ${rate.period}，标记价 ${formatUsd(rate.markPrice)}。`,
        source: rate.provenance.source,
        sourceUrl: rate.provenance.sourceUrl,
        at: rate.updatedAt,
        mode: rate.provenance.mode,
        freshness: rate.provenance.freshness,
        href: `/funding/${rate.pair}`,
      })),
    },
    {
      id: 'flows',
      title: '异常资金流',
      notice: input.flows.length ? sectionNotice(input.flowProvenance, input.flows.length) : (input.flowNotice || sectionNotice(input.flowProvenance, 0)),
      items: input.flows.slice(0, 6).map((flow) => ({
        id: flow.id,
        text: `${flow.asset} ${formatUsd(flow.amountUsd)}，${observationLabel(flow.observation)}。${flow.attributionNote}`,
        source: flow.provenance.source,
        sourceUrl: flow.explorerUrl,
        at: flow.timestamp,
        mode: flow.provenance.mode,
        freshness: flow.provenance.freshness,
        href: `/flows/${flow.id}`,
      })),
    },
    {
      id: 'volatility',
      title: '波动',
      notice: input.anomalies.length || input.scans.length ? null : '暂无数据',
      items: input.anomalies.length
        ? input.anomalies.slice(0, 6).map((alert) => ({
          id: alert.id,
          text: `${alert.symbol} 5 分钟 ${alert.change5m.toFixed(2)}%，${volStatusLabel(alert.status)}。窗口 ${formatShanghai(alert.windowStart)} 至 ${formatShanghai(alert.windowEnd)}。`,
          source: alert.provenance.source,
          sourceUrl: alert.provenance.sourceUrl,
          at: alert.windowEnd,
          mode: alert.provenance.mode,
          freshness: alert.provenance.freshness,
          href: `/volatility/${alert.id}`,
        }))
        : input.scans.slice(0, 4).map((scan) => ({
          id: scan.symbol,
          text: `${scan.symbol} 5 分钟 ${scan.change5m.toFixed(2)}%（${scan.exchange}）。未超过 10%，不是异常警报。`,
          source: scan.exchange,
          sourceUrl: null,
          at: scan.windowEnd,
          mode: input.quotesProvenance.mode,
          freshness: input.quotesProvenance.freshness,
          href: '/volatility',
        })),
    },
  ]
  return {
    title: '每日研究简报',
    generatedAt: input.generatedAt,
    sections,
    disclaimer: RESEARCH_DISCLAIMER,
    delivery: deliveryStatus(input.webhookSet),
  }
}

function sectionNotice(provenance: Provenance, count: number): string | null {
  if (provenance.mode === 'unconfigured') return provenance.note || '未配置'
  if (!count) return provenance.freshness === 'stale' ? '数据延迟' : '暂无数据'
  if (provenance.freshness === 'stale') return '数据延迟'
  return null
}
