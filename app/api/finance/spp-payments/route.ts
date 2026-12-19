import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

async function financeContext() {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') return null
  return context
}

export async function POST(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })

  try {
    const body = await req.json()
    const sppId = String(body?.spp_id ?? '')
    const nominal = Number(body?.nominal)
    const tanggal = String(body?.tanggal ?? '')
    const metode = String(body?.metode_pembayaran ?? '')
    const bank = String(body?.bank_tujuan ?? '').trim()
    const reference = String(body?.reference_no ?? '').trim()
    const catatan = String(body?.catatan ?? '').trim()
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

    if (!uuid.test(sppId)) return NextResponse.json({ error: 'Tagihan tidak valid.' }, { status: 400 })
    if (!Number.isSafeInteger(nominal) || nominal <= 0) return NextResponse.json({ error: 'Nominal harus bilangan bulat positif.' }, { status: 400 })
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(Date.parse(`${tanggal}T00:00:00Z`))) return NextResponse.json({ error: 'Tanggal pembayaran tidak valid.' }, { status: 400 })
    if (!['Cash', 'Transfer'].includes(metode)) return NextResponse.json({ error: 'Metode pembayaran tidak valid.' }, { status: 400 })
    if (metode === 'Transfer' && !bank) return NextResponse.json({ error: 'Pilih bank tujuan untuk transfer.' }, { status: 400 })
    if (bank.length > 100 || reference.length > 100 || catatan.length > 500) return NextResponse.json({ error: 'Keterangan terlalu panjang.' }, { status: 400 })

    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('finance_record_spp_payment', {
      p_spp_id: sppId,
      p_nominal: nominal,
      p_tanggal: tanggal,
      p_metode: metode,
      p_bank: bank || null,
      p_reference: reference || null,
      p_catatan: catatan || null,
      p_actor: context.userId,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ success: true, transaction_id: data }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Permintaan pembayaran tidak valid.' }, { status: 400 })
  }
}

export async function PATCH(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })

  try {
    const body = await req.json()
    const id = String(body?.transaction_id ?? '')
    const reason = String(body?.reason ?? '').trim()
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuid.test(id)) return NextResponse.json({ error: 'ID transaksi tidak valid.' }, { status: 400 })
    if (reason.length > 300) return NextResponse.json({ error: 'Alasan terlalu panjang.' }, { status: 400 })

    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('finance_void_spp_payment', {
      p_transaction_id: id,
      p_actor: context.userId,
      p_reason: reason || 'Koreksi Finance',
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ success: true, spp_id: data })
  } catch {
    return NextResponse.json({ error: 'Permintaan pembatalan tidak valid.' }, { status: 400 })
  }
}
