import { groupRoles } from './roles'

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message)
}

const notes = groupRoles([
  { text: 'BTC 1', citationIds: ['q-btc'], role: 'market' },
  { text: '新闻甲', citationIds: ['n-1'], role: 'news' },
  { text: '费率', citationIds: ['f-1'], role: 'funding' },
], { fillEmpty: true, lead: 'risk' })

assert(notes[0]?.id === 'risk', 'risk check leads with the risk role')
assert(notes[0]?.unknowns[0] === '暂无数据', 'empty role does not invent a fact')
assert(notes.some((note) => note.facts[0]?.citationIds[0] === 'q-btc'), 'market citation id is kept')
assert(notes.every((note) => note.facts.every((fact) => fact.citationIds.length > 0) || note.unknowns.includes('暂无数据')), 'every shown fact is cited or the role is empty')

const narrow = groupRoles([{ text: '只有行情', citationIds: ['q'], role: 'market' }])
assert(narrow.length === 0, 'a single role stays a normal answer')

console.log('roles ok')
