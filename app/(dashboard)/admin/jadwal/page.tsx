// app/(dashboard)/admin/jadwal/page.tsx

import { redirect } from 'next/navigation'
import { getAuthorizedClient } from '@/lib/authz'
import type { Profile, Siswa } from '@/lib/types'
import JadwalClient from './JadwalClient'

type TentorOption = Pick<Profile, 'id' | 'full_name'>
type SiswaOption = Pick<Siswa, 'id' | 'nama' | 'kelas'>

export default async function JadwalPage() {
  const auth = await getAuthorizedClient(['admin', 'superadmin'])
  if (!auth) {
    redirect('/unauthorized')
  }
  const { supabase } = auth

  const [tentorProfileResult, tentorRoleResult, siswaResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('role', 'tentor')
      .order('full_name', { ascending: true }),

    supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'tentor'),

    supabase
      .from('siswa')
      .select('id, nama, kelas')
      .order('nama', { ascending: true }),
  ])

  const tentorError = tentorProfileResult.error ?? tentorRoleResult.error
  const siswaError = siswaResult.error

  const roleTentorIds = Array.from(
    new Set(
      (tentorRoleResult.data ?? [])
        .map((r: any) => String(r.user_id || '').trim())
        .filter(Boolean)
    )
  )
  const existingTentorIds = new Set(
    (tentorProfileResult.data ?? []).map((p: any) => p.id)
  )
  const missingRoleTentorIds = roleTentorIds.filter((id) => !existingTentorIds.has(id))

  let extraTentorProfiles: TentorOption[] = []
  if (missingRoleTentorIds.length > 0) {
    const { data: extraProfiles } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', missingRoleTentorIds)
    extraTentorProfiles = (extraProfiles ?? []) as TentorOption[]
  }

  const mergedTentors = [
    ...((tentorProfileResult.data ?? []) as TentorOption[]),
    ...extraTentorProfiles,
  ].sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''))

  const tentorResult = { data: mergedTentors, error: tentorError }

  if (tentorError || siswaError) {
    const error = tentorError ?? siswaError

    console.error('Gagal mengambil data jadwal:', {
      tentorError,
      siswaError,
    })

    return (
      <div className="px-6 pb-6 mt-4">
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h1 className="text-lg font-semibold text-red-600">
            Gagal mengambil data jadwal
          </h1>

          <p className="mt-2 text-sm text-red-500">
            {error?.message ??
              'Terjadi kesalahan saat mengambil data tentor dan siswa.'}
          </p>
        </div>
      </div>
    )
  }

  const tentorList: TentorOption[] = (tentorResult.data ?? []).map(
    (tentor) => ({
      id: tentor.id,
      full_name: tentor.full_name,
    })
  )

  const siswaList: SiswaOption[] = (siswaResult.data ?? []).map(
    (siswa) => ({
      id: siswa.id,
      nama: siswa.nama,
      kelas: siswa.kelas,
    })
  )

  return (
    <JadwalClient
      tentorList={tentorList}
      siswaList={siswaList}
    />
  )
}