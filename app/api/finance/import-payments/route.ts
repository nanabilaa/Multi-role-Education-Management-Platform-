import { NextRequest, NextResponse } from 'next/server'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
export const runtime = 'nodejs'
export async function POST(req: NextRequest) {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  try {
    const body = await req.json(); const rows = body?.rows
    if (!Array.isArray(rows) || rows.length !== 144) return NextResponse.json({ error: 'File historis harus berisi tepat 144 transaksi.' }, { status: 400 })
    const refs = rows.map((r: any) => String(r?.source_ref ?? '').trim())
    if (refs.some((x: string) => !/^TRX-\d{4,}$/.test(x)) || new Set(refs).size !== rows.length) return NextResponse.json({ error: 'Nomor transaksi sumber kosong, tidak valid, atau duplikat.' }, { status: 400 })
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('finance_import_historical_spp_payments', { p_rows: rows, p_actor: context.userId })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ success: true, result: data })
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Import gagal.' }, { status: 400 }) }
}
