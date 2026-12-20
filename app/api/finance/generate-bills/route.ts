import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'
import { sendNotifications } from '@/lib/notifications'

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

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

    // Kirim notifikasi tagihan ke orang tua siswa terkait
    const { data: bills } = await supabase
      .from('spp')
      .select('id, nominal, siswa:siswa(nama, ortu_id)')
      .eq('bulan', month)
      .eq('tahun', year)
      .eq('status', 'belum')

    if (bills && bills.length > 0) {
      const bulanLabel = NAMA_BULAN[month - 1] ?? String(month)
      const items = bills
        .map((bill: any) => {
          const siswa = Array.isArray(bill.siswa) ? bill.siswa[0] : bill.siswa
          if (!siswa?.ortu_id) return null
          const nominal = Number(bill.nominal || 0).toLocaleString('id-ID')
          return {
            userId: String(siswa.ortu_id),
            title: `Tagihan SPP ${bulanLabel} ${year}`,
            body: `Tagihan SPP ${siswa.nama || 'Ananda'} sebesar Rp ${nominal} telah diterbitkan.`,
            type: 'tagihan' as const,
            link: '/ortu/tagihan',
          }
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)

      if (items.length > 0) {
        await sendNotifications(items)
      }
    }

    return NextResponse.json({ success: true, result })
  } catch {
    return NextResponse.json({ error: 'Permintaan generate tagihan tidak valid.' }, { status: 400 })
  }
}
