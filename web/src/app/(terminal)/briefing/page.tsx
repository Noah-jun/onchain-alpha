'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { DailyBriefing } from '@/research/briefing'
import { formatShanghai, freshnessLabel, modeLabel } from '@/domain/format'
import { readSettings } from '@/components/terminal/settings'
import { ErrorBlock, LoadingBlock, PageIntro, useResearch } from '@/components/terminal/ui'

export default function BriefingPage() {
  const [watch, setWatch] = useState<string[] | null>(null)
  useEffect(() => setWatch(readSettings().watchlist), [])
  const url = watch ? `/api/research/briefing?watch=${encodeURIComponent(watch.join(','))}` : null
  const state = useResearch<DailyBriefing>(url, 0)
  return (
    <div>
      <PageIntro kicker="简报" title="每日研究简报">
        汇总今天已经拉到的行情、新闻、资金费率和异常资金流。每条都带来源和时间。这里不推送、不下单，也不是投资建议。
      </PageIntro>
      {!watch || (state.loading && !state.data) ? <LoadingBlock /> : null}
      {state.error && !state.data ? <ErrorBlock message={state.error} onRetry={state.reload} /> : null}
      {state.data ? <BriefingView briefing={state.data} /> : null}
    </div>
  )
}

function BriefingView({ briefing }: { briefing: DailyBriefing }) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-neutral-500">生成于 {formatShanghai(briefing.generatedAt)}（上海）</p>
      <section className="rounded-lg border border-[#e7e7e4] bg-white p-4 text-sm leading-6">
        <p>{briefing.delivery.state === 'unconfigured' ? '未配置' : '已配置'} · {briefing.delivery.note}</p>
        <p className="mt-2 text-xs text-neutral-500">
          <Link className="underline" href="/assistant">在研究助手里做每日复盘或风险检查</Link>
        </p>
      </section>
      {briefing.sections.map((section) => (
        <section key={section.id} className="rounded-lg border border-[#e7e7e4] bg-white p-4">
          <h2 className="text-sm font-semibold">{section.title}</h2>
          {section.notice ? <p className="mt-2 text-sm text-neutral-600">{section.notice}</p> : null}
          {section.items.length ? (
            <ul className="mt-3 space-y-3 text-sm leading-6">
              {section.items.map((item) => (
                <li key={item.id} className="border-t border-[#f0f0ee] pt-3 first:border-t-0 first:pt-0">
                  {item.href ? <Link href={item.href} className="hover:underline">{item.text}</Link> : <p>{item.text}</p>}
                  <p className="mt-1 text-xs text-neutral-500">
                    {item.source} · {item.freshness === 'stale' ? freshnessLabel(item.freshness) : modeLabel(item.mode)} · {formatShanghai(item.at)}
                    {item.sourceUrl ? <a className="ml-2 underline" href={item.sourceUrl} target="_blank" rel="noreferrer">来源链接</a> : null}
                  </p>
                </li>
              ))}
            </ul>
          ) : !section.notice ? <p className="mt-3 text-sm text-neutral-500">暂无数据</p> : null}
        </section>
      ))}
      <p className="text-xs leading-5 text-neutral-500">{briefing.disclaimer}</p>
    </div>
  )
}
