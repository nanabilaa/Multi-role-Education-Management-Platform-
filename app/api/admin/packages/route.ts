import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasActiveRole } from '@/lib/authz'

function validPackage(input: any) {
  const name = typeof input?.name === 'string' ? input.name.trim() : ''
  const price = Number(input?.price)
  return name.length >= 2 && name.length <= 100 && Number.isFinite(price) && price >= 0
}

export async function GET() {
  if (!(await hasActiveRole('admin'))) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('finance_packages')
    .select('id, name, description, duration, price, is_active, created_at, updated_at')
    .order('name', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ packages: data ?? [] })
}

export async function POST(req: Request) {
  if (!(await hasActiveRole('admin'))) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  try {
    const body = await req.json()
    if (!validPackage(body)) {
      return NextResponse.json({ error: 'Nama paket dan harga yang valid wajib diisi.' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('finance_packages')
      .insert({
        name: body.name.trim(),
        description: typeof body.description === 'string' ? body.description.trim() : null,
        duration: typeof body.duration === 'string' ? body.duration.trim() : null,
        price: Math.round(Number(body.price)),
        is_active: body.is_active !== false,
      })
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ package: data }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Data paket tidak valid.' }, { status: 400 })
  }
}

export async function PATCH(req: Request) {
  if (!(await hasActiveRole('admin'))) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  try {
    const body = await req.json()
    if (typeof body?.id !== 'string' || !validPackage(body)) {
      return NextResponse.json({ error: 'ID, nama paket, dan harga yang valid wajib diisi.' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('finance_packages')
      .update({
        name: body.name.trim(),
        description: typeof body.description === 'string' ? body.description.trim() : null,
        duration: typeof body.duration === 'string' ? body.duration.trim() : null,
        price: Math.round(Number(body.price)),
        is_active: body.is_active !== false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', body.id)
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ package: data })
  } catch {
    return NextResponse.json({ error: 'Data paket tidak valid.' }, { status: 400 })
  }
}

export async function DELETE(req: Request) {
  if (!(await hasActiveRole('admin'))) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  try {
    const { id } = await req.json()
    if (typeof id !== 'string' || !id) {
      return NextResponse.json({ error: 'ID paket wajib diisi.' }, { status: 400 })
    }

    // Nonaktifkan, jangan hapus fisik agar histori simulasi tetap terbaca.
    const supabase = createAdminClient()
    const { error } = await supabase
      .from('finance_packages')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 })
  }
}
