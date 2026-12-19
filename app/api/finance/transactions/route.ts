import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

const METHODS = ['Cash', 'Transfer'] as const
const KINDS = ['pemasukan', 'pengeluaran'] as const

async function financeContext() {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') return null
  return context
}

function validate(body: any) {
  const jenis = String(body?.jenis ?? '')
  const kategori = String(body?.kategori ?? 'custom')
  const subKategori = String(body?.sub_kategori ?? '').trim()
  const nominal = Number(body?.nominal)
  const tanggal = String(body?.tanggal ?? '')
  const metode = body?.metode_pembayaran ? String(body.metode_pembayaran) : null
  const bank = body?.bank_tujuan ? String(body.bank_tujuan).trim() : null
  const deskripsi = body?.deskripsi ? String(body.deskripsi).trim() : ''
  const penerima = body?.penerima ? String(body.penerima).trim() : null
  const reference = body?.reference_no ? String(body.reference_no).trim() : null

  if (!KINDS.includes(jenis as any)) return { error: 'Jenis transaksi tidak valid.' }
  if (!['custom', 'spp', 'honor'].includes(kategori)) return { error: 'Kategori transaksi tidak valid.' }
  if (!Number.isSafeInteger(nominal) || nominal <= 0) return { error: 'Nominal harus berupa bilangan bulat positif.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(Date.parse(`${tanggal}T00:00:00Z`))) return { error: 'Tanggal transaksi tidak valid.' }
  if (metode && !METHODS.includes(metode as any)) return { error: 'Metode pembayaran harus Cash atau Transfer.' }
  if (metode === 'Transfer' && !bank) return { error: 'Pilih bank tujuan untuk transaksi transfer.' }
  if (subKategori.length > 100 || deskripsi.length > 500 || (penerima?.length ?? 0) > 160 || (reference?.length ?? 0) > 100) return { error: 'Ada keterangan yang terlalu panjang.' }

  return {
    value: {
      jenis,
      kategori,
      sub_kategori: subKategori || null,
      nominal,
      tanggal,
      metode_pembayaran: metode,
      bank_tujuan: metode === 'Transfer' ? bank : null,
      penerima,
      reference_no: reference,
      deskripsi: deskripsi || subKategori || (jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'),
    },
  }
}

export async function POST(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })

  try {
    const parsed = validate(await req.json())
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('transaksi_dana')
      .insert({
        ...parsed.value,
        created_by: context.userId,
        updated_by: context.userId,
        status_transaksi: 'posted',
      })
      .select('id')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    await supabase.from('cbs_audit_logs').insert({
      actor_id: context.userId,
      action: 'finance.transaction.created',
      target_table: 'transaksi_dana',
      target_id: data.id,
      detail: `${parsed.value.jenis}: ${parsed.value.sub_kategori ?? parsed.value.kategori} (${parsed.value.nominal})`,
    })
    return NextResponse.json({ success: true, id: data.id }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Permintaan transaksi tidak valid.' }, { status: 400 })
  }
}

export async function PATCH(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })

  try {
    const body = await req.json()
    const id = String(body?.id ?? '')
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'ID transaksi tidak valid.' }, { status: 400 })
    }
    const parsed = validate(body)
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const supabase = createAdminClient()
    const { data: current, error: currentError } = await supabase
      .from('transaksi_dana')
      .select('id, spp_id, kategori')
      .eq('id', id)
      .maybeSingle()
    if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 })
    if (!current) return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 })
    if (current.spp_id || current.kategori === 'spp') {
      return NextResponse.json({ error: 'Transaksi yang terhubung dengan tagihan SPP harus dikoreksi melalui alur pembayaran agar saldo tagihan tetap konsisten.' }, { status: 409 })
    }

    const { data, error } = await supabase
      .from('transaksi_dana')
      .update({ ...parsed.value, updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status_transaksi', 'posted')
      .select('id')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Transaksi tidak ditemukan atau sudah dibatalkan.' }, { status: 404 })
    await supabase.from('cbs_audit_logs').insert({
      actor_id: context.userId,
      action: 'finance.transaction.updated',
      target_table: 'transaksi_dana',
      target_id: id,
      detail: 'Data transaksi diperbarui oleh Finance.',
    })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Permintaan transaksi tidak valid.' }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })

  try {
    const body = await req.json()
    const id = String(body?.id ?? '')
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'ID transaksi tidak valid.' }, { status: 400 })
    }
    const supabase = createAdminClient()
    const { data: current, error: currentError } = await supabase
      .from('transaksi_dana')
      .select('id, spp_id, kategori')
      .eq('id', id)
      .maybeSingle()
    if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 })
    if (!current) return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 })
    if (current.spp_id || current.kategori === 'spp') {
      return NextResponse.json({ error: 'Transaksi yang terhubung dengan tagihan SPP tidak dapat dibatalkan dari buku kas umum. Gunakan alur koreksi pembayaran.' }, { status: 409 })
    }

    const { data, error } = await supabase
      .from('transaksi_dana')
      .update({ status_transaksi: 'void', updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status_transaksi', 'posted')
      .select('id')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'Transaksi tidak ditemukan atau sudah dibatalkan.' }, { status: 404 })
    await supabase.from('cbs_audit_logs').insert({
      actor_id: context.userId,
      action: 'finance.transaction.voided',
      target_table: 'transaksi_dana',
      target_id: id,
      detail: 'Transaksi dibatalkan tanpa menghapus riwayat.',
    })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Permintaan pembatalan tidak valid.' }, { status: 400 })
  }
}
