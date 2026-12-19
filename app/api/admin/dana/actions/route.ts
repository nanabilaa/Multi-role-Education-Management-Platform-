import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'
import { sendNotifications } from '@/lib/notifications'

async function callDanaAction(action: string, payload: Record<string, unknown>, userId: string) {
  const supabase = createAdminClient()

  switch (action) {
    case 'update_student_jenis_kelas': {
      const studentId = String(payload.studentId || '').trim()
      const jenisKelas = String(payload.jenisKelas || '').trim()
      if (!studentId || !['Reguler', 'UTBK', 'Intensif'].includes(jenisKelas)) {
        return { error: 'Data jenis kelas tidak valid.', status: 400 }
      }
      const { error } = await supabase
        .from('siswa')
        .update({ jenis_kelas: jenisKelas })
        .eq('id', studentId)
      if (error) return { error: error.message, status: 500 }
      return { ok: true }
    }

    case 'create_family_invoice': {
      const { data: invoiceId, error } = await supabase.rpc('create_family_invoice', {
        p_ortu_id: payload.p_ortu_id ?? null,
        p_tagih_kepada: payload.p_tagih_kepada,
        p_tanggal_invoice: payload.p_tanggal_invoice,
        p_tanggal_jatuh_tempo: payload.p_tanggal_jatuh_tempo,
        p_diskon: payload.p_diskon,
        p_catatan: payload.p_catatan ?? null,
        p_items: payload.p_items,
      })
      if (error) return { error: error.message, status: 500 }

      const items = Array.isArray(payload.p_items) ? payload.p_items : []
      const studentIds = Array.from(
        new Set(items.map((item: Record<string, unknown>) => String(item.siswa_id || '')).filter(Boolean))
      )
      if (studentIds.length > 0) {
        const { data: students } = await supabase
          .from('siswa')
          .select('id, nama, ortu_id')
          .in('id', studentIds)
        const notifications = (students ?? [])
          .filter((s) => Boolean(s.ortu_id))
          .map((s) => ({
            userId: String(s.ortu_id),
            title: 'Tagihan Baru Tersedia',
            body: `Tagihan baru untuk ${s.nama} telah diterbitkan. Silakan cek detail pembayaran.`,
            type: 'tagihan' as const,
            link: '/ortu/tagihan',
          }))
        await sendNotifications(notifications)
      } else if (payload.p_ortu_id) {
        await sendNotifications([
          {
            userId: String(payload.p_ortu_id),
            title: 'Tagihan Baru Tersedia',
            body: 'Faktur tagihan bimbel baru telah diterbitkan. Silakan cek menu Tagihan.',
            type: 'tagihan',
            link: '/ortu/tagihan',
          },
        ])
      }

      return { invoiceId }
    }

    case 'get_family_invoice': {
      const familyInvoiceId = String(payload.familyInvoiceId || '').trim()
      if (!familyInvoiceId) return { error: 'ID faktur tidak valid.', status: 400 }
      const { data, error } = await supabase
        .from('family_invoices')
        .select(
          `
          id,
          invoice_no,
          ortu_id,
          tagih_kepada,
          tanggal_invoice,
          tanggal_jatuh_tempo,
          subtotal,
          diskon,
          total,
          catatan,
          created_at,
          items:family_invoice_items (
            id,
            siswa_id,
            spp_id,
            nama_item,
            periode,
            qty,
            harga_satuan,
            gross_total,
            discount_allocated,
            net_total,
            urutan,
            siswa:siswa_id (
              id,
              nama,
              kelas,
              jenis_kelas,
              sekolah,
              ortu_id,
              nama_ortu
            ),
            spp:spp_id (
              id,
              dibayar,
              status,
              tanggal_bayar
            )
          )
        `
        )
        .eq('id', familyInvoiceId)
        .single()
      if (error) return { error: error.message, status: 500 }
      return { invoice: data }
    }

    case 'generate_monthly_bills': {
      const rows = Array.isArray(payload.rows) ? payload.rows : []
      if (rows.length === 0) return { error: 'Daftar tagihan kosong.', status: 400 }
      const insertRows = rows.map((row: Record<string, unknown>) => ({
        ...row,
        updated_by: userId,
      }))
      const { error } = await supabase.from('spp').insert(insertRows)
      if (error) return { error: error.message, status: 500 }

      const studentIds = Array.from(
        new Set(insertRows.map((row) => String((row as Record<string, unknown>).siswa_id || '')).filter(Boolean))
      )
      if (studentIds.length > 0) {
        const { data: students } = await supabase
          .from('siswa')
          .select('id, nama, ortu_id')
          .in('id', studentIds)
        const rowByStudent = new Map<string, Record<string, unknown>>(
          insertRows.map((row) => [String((row as Record<string, unknown>).siswa_id || ''), row])
        )
        const notifications = (students ?? [])
          .filter((s) => Boolean(s.ortu_id))
          .map((s) => {
            const bill = rowByStudent.get(s.id)
            const nominal = Number(bill?.nominal || 0).toLocaleString('id-ID')
            return {
              userId: String(s.ortu_id),
              title: 'Tagihan SPP Baru',
              body: `Tagihan SPP untuk ${s.nama} sebesar Rp${nominal} telah terbit.`,
              type: 'tagihan' as const,
              link: '/ortu/tagihan',
            }
          })
        await sendNotifications(notifications)
      }

      return { ok: true }
    }

    case 'add_spp_payment': {
      const sppId = String(payload.sppId || '').trim()
      const newPaid = Number(payload.newPaid || 0)
      const isPaidOff = Boolean(payload.isPaidOff)
      const today = String(payload.today || '').trim()
      const amount = Number(payload.amount || 0)
      const deskripsi = String(payload.deskripsi || '').trim()
      const siswaId = payload.siswaId ? String(payload.siswaId) : null
      const subKategori = String(payload.subKategori || 'Cicilan SPP')

      const { error: updateError } = await supabase
        .from('spp')
        .update({
          dibayar: newPaid,
          status: isPaidOff ? 'lunas' : 'belum',
          tanggal_bayar: today,
          updated_by: userId,
        })
        .eq('id', sppId)

      if (updateError) return { error: updateError.message, status: 500 }

      const { error: trxError } = await supabase.from('transaksi_dana').insert({
        jenis: 'pemasukan',
        kategori: 'spp',
        sub_kategori: subKategori,
        nominal: amount,
        tanggal: today,
        deskripsi,
        siswa_id: siswaId,
        spp_id: sppId,
        created_by: userId,
      })

      if (trxError) return { error: trxError.message, status: 500 }
      return { ok: true }
    }

    case 'reset_spp_payment': {
      const sppId = String(payload.sppId || '').trim()
      const keterangan = String(payload.keterangan || 'Pembayaran/cicilan direset oleh admin')

      const { error: updateError } = await supabase
        .from('spp')
        .update({
          status: 'belum',
          dibayar: 0,
          tanggal_bayar: null,
          updated_by: userId,
          keterangan,
        })
        .eq('id', sppId)

      if (updateError) return { error: updateError.message, status: 500 }

      const { error: deleteError } = await supabase
        .from('transaksi_dana')
        .delete()
        .eq('spp_id', sppId)
        .eq('kategori', 'spp')
        .eq('jenis', 'pemasukan')

      if (deleteError) return { error: deleteError.message, status: 500 }
      return { ok: true }
    }

    case 'reset_all_spp': {
      const { error: deleteTrxError } = await supabase
        .from('transaksi_dana')
        .delete()
        .eq('kategori', 'spp')

      if (deleteTrxError) {
        return { error: `Gagal hapus transaksi pembayaran SPP: ${deleteTrxError.message}`, status: 500 }
      }

      const { error: deleteFamilyInvoiceError } = await supabase
        .from('family_invoices')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')

      if (deleteFamilyInvoiceError) {
        return { error: `Gagal hapus faktur keluarga: ${deleteFamilyInvoiceError.message}`, status: 500 }
      }

      const { error: deleteSppError } = await supabase
        .from('spp')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')

      if (deleteSppError) {
        return { error: `Gagal hapus tagihan SPP: ${deleteSppError.message}`, status: 500 }
      }

      return { ok: true }
    }

    case 'add_transaksi': {
      const row = (payload.row || {}) as Record<string, unknown>
      const { error } = await supabase.from('transaksi_dana').insert({
        ...row,
        created_by: userId,
      })
      if (error) return { error: error.message, status: 500 }
      return { ok: true }
    }

    case 'pay_tutor': {
      const tentorId = String(payload.tentorId || '').trim()
      const nominal = Number(payload.nominal || 0)
      const today = String(payload.today || '').trim()
      const deskripsi = String(payload.deskripsi || '').trim()

      const { error: honorError } = await supabase.from('honor').insert({
        tentor_id: tentorId,
        jumlah_honor: nominal,
        tanggal_bayar: new Date().toISOString(),
      })

      if (honorError) return { error: honorError.message, status: 500 }

      const { error: trxError } = await supabase.from('transaksi_dana').insert({
        jenis: 'pengeluaran',
        kategori: 'honor',
        sub_kategori: 'Honor Tentor',
        nominal,
        tanggal: today,
        deskripsi,
        tentor_id: tentorId,
        created_by: userId,
      })

      if (trxError) {
        return { error: `Honor tersimpan, tapi gagal masuk laporan: ${trxError.message}`, status: 500 }
      }
      return { ok: true }
    }

    case 'reset_report': {
      const { error } = await supabase
        .from('transaksi_dana')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
      if (error) return { error: error.message, status: 500 }
      return { ok: true }
    }

    default:
      return { error: 'Aksi tidak dikenal.', status: 400 }
  }
}

export async function POST(req: NextRequest) {
  const context = await getRoleContext()
  const isAuthorized =
    context &&
    ((context.roles.includes('admin') && context.activeRole === 'admin') ||
      context.activeRole === 'superadmin' ||
      (context.roles.includes('finance') && context.activeRole === 'finance'))

  if (!isAuthorized) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const action = String(body?.action || '').trim()
    const result = await callDanaAction(action, body?.payload ?? {}, context.userId)
    if ('error' in result && result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 500 })
    }
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memproses aksi keuangan.' },
      { status: 500 }
    )
  }
}
