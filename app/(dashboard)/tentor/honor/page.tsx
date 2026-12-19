// app/(dashboard)/tentor/honor/page.tsx
import { createClient } from '@/lib/supabase/server'
import { formatTanggal } from '@/lib/utils'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'

export default async function HistoryHonor() {
  const supabase = await createClient()

  // Ambil user id dari Supabase auth
  const { data: { user } } = await supabase.auth.getUser()

  // Query untuk mengambil data honor dengan menggunakan user.id
  const { data: honorList, error } = await supabase
    .from('honor')
    .select(`
      id,
      sesi_id,
      jumlah_honor,
      tanggal_bayar,
      sesi: sesi(mapel, tanggal)
    `)
    .eq('tentor_id', user?.id)  // Ganti auth.uid() dengan user.id
    .order('tanggal_bayar', { ascending: false })

  if (error) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold text-red-500">Gagal mengambil history honor</h1>
        <p>{error.message}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">History Penerimaan Honor</h1>
          <p className="text-sm text-slate-500">Riwayat honor yang telah diberikan oleh admin.</p>
        </div>
        <ExportDocumentButtons
          compact
          title="Riwayat Penerimaan Honor Tentor"
          subtitle={`Total pencatatan: ${(honorList ?? []).length} transaksi`}
          filename="riwayat-honor-tentor"
          summary={[
            {
              label: 'Total Honor',
              value: `Rp${(honorList ?? []).reduce((s: number, h: any) => s + Number(h.jumlah_honor || 0), 0).toLocaleString('id-ID')}`,
            },
          ]}
          columns={[
            { header: 'Tanggal Bayar', key: 'tanggal_bayar' },
            { header: 'Mata Pelajaran', key: 'mapel' },
            { header: 'Tanggal Sesi', key: 'tanggal_sesi' },
            { header: 'Jumlah Honor', key: 'honor', align: 'right' },
          ]}
          rows={(honorList ?? []).map((honor: any) => ({
            tanggal_bayar: honor.tanggal_bayar ? formatTanggal(honor.tanggal_bayar) : '-',
            mapel: honor.sesi?.mapel || '-',
            tanggal_sesi: honor.sesi?.tanggal ? formatTanggal(honor.sesi.tanggal) : '-',
            honor: `Rp${Number(honor.jumlah_honor || 0).toLocaleString('id-ID')}`,
          }))}
        />
      </div>

      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold">Tanggal Bayar</th>
                <th className="px-4 py-3 text-xs font-semibold">Sesi</th>
                <th className="px-4 py-3 text-xs font-semibold">Honor</th>
              </tr>
            </thead>
            <tbody>
              {(honorList ?? []).map((honor: any) => (
                <tr key={honor.id} className="border-b border-slate-200">
                  <td className="px-4 py-3">{formatTanggal(honor.tanggal_bayar)}</td>
                  <td className="px-4 py-3">{honor.sesi?.mapel}</td>
                  <td className="px-4 py-3">Rp {honor.jumlah_honor.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}