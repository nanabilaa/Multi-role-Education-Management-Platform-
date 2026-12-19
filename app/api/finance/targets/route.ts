import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

export async function POST(req: Request) {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') {
    return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const month = Number(body.month)
    const year = Number(body.year)
    const revenueTarget = Number(body.revenue_target)
    const profitTarget = body.profit_target === '' || body.profit_target == null
      ? null
      : Number(body.profit_target)

    if (!Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(year) || year < 2000 || year > 2200 ||
        !Number.isFinite(revenueTarget) || revenueTarget < 0 ||
        (profitTarget !== null && (!Number.isFinite(profitTarget) || profitTarget < 0))) {
      return NextResponse.json({ error: 'Periode dan nilai target tidak valid.' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('finance_targets')
      .upsert({
        month,
        year,
        revenue_target: Math.round(revenueTarget),
        profit_target: profitTarget === null ? null : Math.round(profitTarget),
        notes: typeof body.notes === 'string' ? body.notes.trim() : null,
        created_by: context.userId,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'month,year' })
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ target: data })
  } catch {
    return NextResponse.json({ error: 'Data target tidak valid.' }, { status: 400 })
  }
}
