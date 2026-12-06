import { NextResponse } from 'next/server'
import { getOrderBook } from '@/research/service'
import { withClientKeys } from '@/research/requestSecrets'

export const dynamic = 'force-dynamic'
export const preferredRegion = 'hkg1'

export async function GET(request: Request, context: { params: { symbol: string } }) {
  return withClientKeys(request, async () => {
    const payload = await getOrderBook(context.params.symbol)
    return NextResponse.json(payload)
  })
}
