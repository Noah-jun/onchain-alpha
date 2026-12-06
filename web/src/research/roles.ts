import type { CitedText, ResearchRoleId, RoleNote } from '@/domain/types'

export const ROLE_ORDER: ResearchRoleId[] = ['market', 'news', 'flows', 'funding', 'risk']

export const ROLE_LABEL: Record<ResearchRoleId, string> = {
  market: '行情',
  news: '新闻',
  flows: '资金流',
  funding: '资金费率',
  risk: '风险',
}

export interface RoleFact {
  text: string
  citationIds: string[]
  role?: ResearchRoleId
}

export function isResearchRole(value: string | undefined): value is ResearchRoleId {
  return value === 'market' || value === 'news' || value === 'flows' || value === 'funding' || value === 'risk'
}

/**
 * Merge grounded points into role notes. Empty roles stay explicit so the
 * answer does not invent a missing news item or funding print.
 */
export function groupRoles(facts: RoleFact[], options?: { fillEmpty?: boolean; lead?: ResearchRoleId }): RoleNote[] {
  const present = new Set(facts.flatMap((fact) => fact.role && isResearchRole(fact.role) ? [fact.role] : []))
  if (present.size < 2 && !options?.fillEmpty) return []
  let ids = options?.fillEmpty ? [...ROLE_ORDER] : ROLE_ORDER.filter((id) => present.has(id))
  if (ids.length < 2 && !options?.fillEmpty) return []
  if (options?.lead && ids.includes(options.lead)) {
    ids = [options.lead, ...ids.filter((id) => id !== options.lead)]
  }
  return ids.map((id) => {
    const roleFacts = facts.filter((fact) => fact.role === id).slice(0, 6).map(strip)
    return {
      id,
      label: ROLE_LABEL[id],
      facts: roleFacts,
      inferences: [],
      unknowns: roleFacts.length ? [] : ['暂无数据'],
    }
  })
}

function strip(fact: RoleFact): CitedText {
  return { text: fact.text, citationIds: fact.citationIds }
}
