import { redirect } from 'next/navigation'
import { BellRing } from 'lucide-react'
import { getAuthorizedClient } from '@/lib/authz'
import AdminBroadcastClient from '@/components/admin/AdminBroadcastClient'

export const dynamic = 'force-dynamic'

export default async function AdminNotifikasiPage() {
  const auth = await getAuthorizedClient(['admin', 'superadmin'])
  if (!auth) {
    redirect('/unauthorized')
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7] px-4 py-6 md:px-8 md:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="rounded-3xl bg-[#063D27] p-6 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight">
                Kirim Notifikasi
              </h1>
              <p className="mt-1 text-sm text-emerald-100">
                Kirim pengumuman atau pemberitahuan langsung ke inbox aplikasi dan notifikasi HP orang tua / tentor.
              </p>
            </div>
          </div>
        </div>

        <AdminBroadcastClient />
      </div>
    </div>
  )
}
