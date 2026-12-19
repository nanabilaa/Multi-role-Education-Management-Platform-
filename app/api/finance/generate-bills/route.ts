import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

export async function POST(req: NextRequest) {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') {
    return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  }
  try {
    const body = await req.json()
    const month = Number(body?.month)
    const year = Number(body?.year)
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100) {
      return NextResponse.json({ error: 'Periode tidak valid.' }, { status: 400 })
    }
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('finance_generate_spp_bills', {
      p_bulan: month, p_tahun: year, p_actor: context.userId,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    const result = Array.isArray(data) ? data[0] : data
    return NextResponse.json({ success: true, result })
  } catch {
    return NextResponse.json({ error: 'Permintaan generate tagihan tidak valid.' }, { status: 400 })
  }
}
