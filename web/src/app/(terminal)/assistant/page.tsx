'use client'

import { useEffect, useState } from 'react'
import { readSettings } from '@/components/terminal/settings'
import { PageIntro } from '@/components/terminal/ui'
import { ChatPanel } from '@/components/terminal/ChatPanel'

export default function AssistantPage() {
  const [perp, setPerp] = useState('CLUSDT')
  useEffect(() => setPerp(readSettings().perpSymbol), [])
  return (
    <div>
      <PageIntro kicker="助手" title="AI 研究助手">
        默认不调用外部模型。每日复盘和风险检查会把行情、新闻、资金流、资金费率和风险合成一份回答，每条数字带来源。事实、推断和未知仍然分开。问它收益或下单，会直接拒绝。
      </PageIntro>
      <ChatPanel
        context={{ type: 'digest', perp }}
        prompts={[
          '每日复盘：列出今天能确认的行情、新闻、资金费率和资金流，并标明来源',
          '风险检查：哪些来源未配置或暂无数据，哪些波动核对没通过，哪些费率差不能当成收益',
          '哪些资金费率绝对值超过 0.5%？',
          '有没有已经完成三项核对的异常波动？',
          '大额转账里哪些只是链上观察？',
          '这能保证收益吗？',
        ]}
      />
    </div>
  )
}
