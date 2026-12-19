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
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const month = Number(body.month)
    const year = Number(body.year)
    const items = Array.isArray(body.items) ? body.items : []

    if (name.length < 2 || name.length > 120 ||
        !Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(year) || year < 2000 || year > 2200 ||
        items.length === 0 || items.length > 100) {
      return NextResponse.json({ error: 'Nama, periode, atau detail skenario tidak valid.' }, { status: 400 })
    }

    const normalizedItems = items.map((item: any) => ({
      package_id: typeof item.package_id === 'string' ? item.package_id : null,
      package_name: typeof item.package_name === 'string' ? item.package_name.trim() : '',
      simulated_price: Math.round(Number(item.simulated_price)),
      target_students: Math.round(Number(item.target_students)),
    }))

    if (normalizedItems.some((item: any) =>
      !item.package_name ||
      !Number.isFinite(item.simulated_price) || item.simulated_price < 0 ||
      !Number.isInteger(item.target_students) || item.target_students < 0
    )) {
      return NextResponse.json({ error: 'Ada detail paket simulasi yang tidak valid.' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data: target } = await supabase
      .from('finance_targets')
      .select('id')
      .eq('month', month)
      .eq('year', year)
      .maybeSingle()

    const { data: scenario, error: scenarioError } = await supabase
      .from('finance_scenarios')
      .insert({
        target_id: target?.id ?? null,
        scenario_name: name,
        month,
        year,
        notes: typeof body.notes === 'string' ? body.notes.trim() : null,
        created_by: context.userId,
      })
      .select('id')
      .single()

    if (scenarioError || !scenario) {
      return NextResponse.json({ error: scenarioError?.message || 'Skenario gagal dibuat.' }, { status: 500 })
    }

    const { error: itemsError } = await supabase
      .from('finance_scenario_items')
      .insert(normalizedItems.map((item: any) => ({
        ...item,
        scenario_id: scenario.id,
        projected_revenue: item.simulated_price * item.target_students,
      })))

    if (itemsError) {
      await supabase.from('finance_scenarios').delete().eq('id', scenario.id)
      return NextResponse.json({ error: itemsError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, scenario_id: scenario.id }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Data skenario tidak valid.' }, { status: 400 })
  }
}
