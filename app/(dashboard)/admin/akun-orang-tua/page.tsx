import { KeyRound, UserCheck, UserPlus, Users, UserX } from 'lucide-react'
import ParentFamilyManager from '@/components/admin/ParentFamilyManager'
import ParentPasswordManager from '@/components/admin/ParentPasswordManager'
import GenerateParentAccountsButton from '@/components/admin/siswa/GenerateParentAccountsButton'
import GenerateSingleParentAccountButton from '@/components/admin/siswa/GenerateSingleParentAccountButton'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function ParentAccountsPage() {
  const context = await getRoleContext()
  const isAuthorized =
    context &&
    ((context.roles.includes('admin') && context.activeRole === 'admin') ||
      context.activeRole === 'superadmin')

  const supabase = isAuthorized ? createAdminClient() : await createClient()

  const [
    { data: allProfiles, error: parentsError },
    { data: ortuRoles, error: rolesError },
    { data: students, error: studentsError },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, login_code, email, phone, role')
      .order('full_name', { ascending: true }),
    supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'ortu'),
    supabase
      .from('siswa')
      .select('id, kode_siswa, nama, kelas, sekolah, ortu_id, nama_ortu, aktif')
      .order('nama', { ascending: true }),
  ])

  if (parentsError || rolesError || studentsError) {
    console.error('[ParentAccountsPage] Query failed', {
      parentsError: parentsError?.message,
      rolesError: rolesError?.message,
      studentsError: studentsError?.message,
    })
    throw new Error('Data akun orang tua atau siswa belum dapat dimuat.')
  }

  const ortuRoleUserIds = new Set((ortuRoles ?? []).map((r) => r.user_id))
  const parentProfiles = (allProfiles ?? []).filter(
    (profile) =>
      String(profile.role || '').trim().toLowerCase() === 'ortu' ||
      ortuRoleUserIds.has(profile.id)
  )

  const familyStudents = (students ?? []).map((student) => ({
    id: student.id,
    kode_siswa: student.kode_siswa,
    nama: student.nama,
    kelas: student.kelas,
    sekolah: student.sekolah,
    ortu_id: student.ortu_id,
    nama_ortu: student.nama_ortu,
    aktif: student.aktif,
  }))

  const studentsByParent = new Map<string, typeof familyStudents>()
  for (const student of familyStudents) {
    if (!student.ortu_id) continue
    const list = studentsByParent.get(student.ortu_id) ?? []
    list.push(student)
    studentsByParent.set(student.ortu_id, list)
  }

  const accounts = parentProfiles.map((profile) => {
    const children = studentsByParent.get(profile.id) ?? []
    return {
      id: profile.id,
      full_name: profile.full_name,
      login_code: profile.login_code,
      email: profile.email,
      phone: profile.phone,
      child_count: children.length,
      children: children.map((c) => ({
        id: c.id,
        nama: c.nama,
        kode_siswa: c.kode_siswa,
        kelas: c.kelas,
      })),
    }
  })

  const activeStudents = familyStudents.filter((s) => s.aktif !== false)
  const linkedActiveCount = activeStudents.filter((s) => Boolean(s.ortu_id)).length
  const missingActiveStudents = activeStudents.filter((s) => !s.ortu_id)
  const unlinkedAccountsCount = accounts.filter((a) => a.child_count === 0).length

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 px-5 pb-12 pt-20 lg:px-8 lg:pt-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-800">
              Manajemen Akses &amp; Keluarga
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900">
              Akun Orang Tua
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Sinkronkan akun keluarga, generate akun otomatis, kelola relasi anak, dan atur kredensial login.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GenerateParentAccountsButton candidateCount={missingActiveStudents.length} />
          <ExportDocumentButtons
            compact
            title="Daftar Akun Orang Tua & Siswa CBS"
            subtitle={`Total akun: ${accounts.length} | Siswa aktif terhubung: ${linkedActiveCount}/${activeStudents.length}`}
            filename="daftar-akun-orang-tua-cbs"
            summary={[
              { label: 'Total Akun Ortu', value: String(accounts.length) },
              { label: 'Siswa Terhubung', value: String(linkedActiveCount) },
              { label: 'Belum Punya Akun', value: String(missingActiveStudents.length) },
            ]}
            columns={[
              { header: 'No', key: 'no', align: 'center' },
              { header: 'Nama Orang Tua', key: 'nama_ortu' },
              { header: 'ID Login', key: 'login_code' },
              { header: 'Password Default', key: 'password_default' },
              { header: 'Email Login', key: 'email' },
              { header: 'No HP', key: 'phone' },
              { header: 'Jumlah Anak', key: 'jumlah_anak', align: 'center' },
              { header: 'Daftar Siswa Terhubung', key: 'siswa' },
            ]}
            rows={accounts.map((acc, idx) => ({
              no: idx + 1,
              nama_ortu: acc.full_name || '-',
              login_code: acc.login_code || '-',
              password_default: 'ortucbs123',
              email:
                acc.email ||
                (acc.login_code ? `${acc.login_code}@bimbelcbs.my.id` : '-'),
              phone: acc.phone || '-',
              jumlah_anak: acc.child_count,
              siswa:
                acc.children
                  .map(
                    (c) =>
                      `${c.kode_siswa ? `[${c.kode_siswa}] ` : ''}${c.nama}${c.kelas ? ` (${c.kelas})` : ''}`
                  )
                  .join(', ') || '-',
            }))}
          />
        </div>
      </div>

      {/* Summary Stats */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DDE9DB] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
              Total Akun Ortu
            </p>
            <Users className="h-4 w-4 text-[#063D27]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#063D27]">{accounts.length}</p>
          <p className="mt-1 text-xs text-slate-500">Terdaftar dengan role ortu</p>
        </div>

        <div className="rounded-2xl border border-[#DDE9DB] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
              Siswa Aktif Terhubung
            </p>
            <UserCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700">
            {linkedActiveCount}
            <span className="text-sm font-bold text-slate-400"> / {activeStudents.length}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Siap pantau di portal ortu</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-amber-800">
              Belum Punya Akun
            </p>
            <UserPlus className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-800">
            {missingActiveStudents.length}
          </p>
          <p className="mt-1 text-xs text-amber-700">Siswa aktif belum ditautkan</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
              Akun Tanpa Siswa
            </p>
            <UserX className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-700">{unlinkedAccountsCount}</p>
          <p className="mt-1 text-xs text-slate-500">Perlu ditautkan atau dicek</p>
        </div>
      </section>

      {/* Missing Active Students Quick Action */}
      {missingActiveStudents.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
          <div className="border-b border-amber-100 bg-amber-50/70 px-5 py-4">
            <h2 className="text-base font-black text-amber-950">
              Siswa Aktif Belum Memiliki Akun Orang Tua ({missingActiveStudents.length})
            </h2>
            <p className="mt-0.5 text-xs text-amber-800">
              Gunakan tombol generate satuan di bawah atau klik &quot;Generate Akun Ortu&quot; di atas untuk membuat semuanya sekaligus dengan password default <code className="font-bold">ortucbs123</code>.
            </p>
          </div>
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {missingActiveStudents.map((student) => (
              <div
                key={student.id}
                className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {student.kode_siswa ? `${student.kode_siswa} · ` : ''}
                    {student.nama}
                  </p>
                  <p className="text-xs text-slate-500">
                    Kelas: {student.kelas || '-'} · Sekolah: {student.sekolah || '-'}
                    {student.nama_ortu ? ` · Wali: ${student.nama_ortu}` : ''}
                  </p>
                </div>
                <GenerateSingleParentAccountButton
                  siswaId={student.id}
                  namaSiswa={student.nama}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <ParentFamilyManager
        accounts={accounts.map((a) => ({
          id: a.id,
          full_name: a.full_name,
          login_code: a.login_code,
        }))}
        students={familyStudents}
      />

      <ParentPasswordManager
        accounts={accounts}
        unlinkedStudents={missingActiveStudents.map((s) => ({
          id: s.id,
          nama: s.nama,
          kode_siswa: s.kode_siswa,
          kelas: s.kelas,
        }))}
      />
    </div>
  )
}
