import { NextRequest, NextResponse } from 'next/server'
import { getKlines } from '@/research/service'
import { withClientKeys } from '@/research/requestSecrets'

export const dynamic = 'force-dynamic'
export const preferredRegion = 'hkg1'

export async function GET(request: NextRequest, context: { params: { symbol: string } }) {
  return withClientKeys(request, async () => {
    const interval = request.nextUrl.searchParams.get('interval') || '1h'
    const payload = await getKlines(context.params.symbol, interval)
    return NextResponse.json(payload)
  })
}
