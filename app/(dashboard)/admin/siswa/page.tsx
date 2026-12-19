import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  CalendarDays,
  CheckCircle2,
  Filter,
  GraduationCap,
  Pencil,
  Plus,
  RotateCcw,
  School,
  Search,
  UserRound,
  UsersRound,
  XCircle,
} from 'lucide-react'

import DeleteButton from '@/components/admin/siswa/DeleteButton'
import GenerateParentAccountsButton from '@/components/admin/siswa/GenerateParentAccountsButton'
import GenerateSingleParentAccountButton from '@/components/admin/siswa/GenerateSingleParentAccountButton'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'
import { formatTanggal } from '@/lib/utils'

interface SearchParams {
  search?: string
  kelas?: string
  status?: string
}

type SiswaRow = {
  id: string
  kode_siswa: string | null
  nama: string
  kelas: string | null
  sekolah: string | null
  tanggal_lahir: string | null
  tanggal_bergabung: string | null
  biaya_bimbel_awal: number | null
  jenis_kelas: string | null
  keterangan: string | null
  alamat: string | null
  aktif: boolean | null
  created_at: string | null
  ortu_id: string | null
  ortu: {
    full_name: string | null
    phone: string | null
  } | null
}

function compareKelas(
  a: string,
  b: string,
) {
  const numberA = Number(
    a.match(/\d+/)?.[0] ??
      Number.MAX_SAFE_INTEGER,
  )

  const numberB = Number(
    b.match(/\d+/)?.[0] ??
      Number.MAX_SAFE_INTEGER,
  )

  if (numberA !== numberB) {
    return numberA - numberB
  }

  return a.localeCompare(b, 'id', {
    numeric: true,
    sensitivity: 'base',
  })
}

export default async function SiswaPage({
  searchParams,
}: {
  searchParams?:
    | SearchParams
    | Promise<SearchParams>
}) {
  const params =
    (await searchParams) ?? {}

  const context = await getRoleContext()
  const isAuthorized =
    context &&
    ((context.roles.includes('admin') && context.activeRole === 'admin') ||
      context.activeRole === 'superadmin')

  const supabase = isAuthorized
    ? createAdminClient()
    : await (await import('@/lib/supabase/server')).createClient()

  let query = supabase
    .from('siswa')
    .select(
      `
        id,
        kode_siswa,
        nama,
        kelas,
        sekolah,
        tanggal_lahir,
        tanggal_bergabung,
        biaya_bimbel_awal,
        jenis_kelas,
        keterangan,
        alamat,
        aktif,
        created_at,
        ortu_id,
        ortu:profiles (
          full_name,
          phone
        )
      `,
    )
    .order('kode_siswa', {
      ascending: true,
      nullsFirst: false,
    })
    .order('nama', {
      ascending: true,
    })

  const search =
    params.search?.trim()

  const selectedKelas =
    params.kelas?.trim()

  if (search) {
    query = query.or(
      `nama.ilike.%${search}%,kode_siswa.ilike.%${search}%`,
    )
  }

  if (selectedKelas) {
    query = query.eq(
      'kelas',
      selectedKelas,
    )
  }

  if (params.status === 'aktif') {
    query = query.eq(
      'aktif',
      true,
    )
  }

  if (
    params.status === 'nonaktif'
  ) {
    query = query.eq(
      'aktif',
      false,
    )
  }

  const [
    filteredResult,
    kelasResult,
    parentAccountCountResult,
  ] = await Promise.all([
    query,

    supabase
      .from('siswa')
      .select('kelas')
      .not('kelas', 'is', null),

    supabase
      .from('siswa')
      .select('id', {
        count: 'exact',
        head: true,
      })
      .eq('aktif', true)
      .is('ortu_id', null),
  ])

  const pageError =
    filteredResult.error ??
    kelasResult.error ??
    parentAccountCountResult.error

  if (pageError) {
    return (
      <main className="min-h-screen bg-[#F8FAF7] px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <section className="rounded-[30px] border border-red-200 bg-red-50 p-6">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-red-600">
              Error
            </p>

            <h1 className="mt-3 text-2xl font-black tracking-tight text-red-700">
              Gagal mengambil data siswa
            </h1>

            <p className="mt-2 text-sm font-semibold leading-7 text-red-600">
              {pageError.message}
            </p>
          </section>
        </div>
      </main>
    )
  }

  const siswaList =
    (filteredResult.data ??
      []) as unknown as SiswaRow[]

  const kelasOptions =
    Array.from(
      new Set(
        (kelasResult.data ?? [])
          .map((row) =>
            row.kelas?.trim(),
          )
          .filter(
            (
              kelas,
            ): kelas is string =>
              Boolean(kelas),
          ),
      ),
    ).sort(compareKelas)

  const parentAccountCandidateCount =
    parentAccountCountResult.count ??
    0

  const totalSiswa =
    siswaList.length

  const totalAktif =
    siswaList.filter(
      (siswa) =>
        Boolean(siswa.aktif),
    ).length

  const totalNonaktif =
    siswaList.filter(
      (siswa) =>
        !Boolean(siswa.aktif),
    ).length

  const totalKelas =
    new Set(
      siswaList
        .map((siswa) =>
          siswa.kelas?.trim(),
        )
        .filter(Boolean),
    ).size

  return (
    <main className="min-h-screen bg-[#F8FAF7] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <section className="overflow-hidden rounded-[32px] border border-[#E7EFE6] bg-white">
          <div className="grid gap-5 p-6 lg:grid-cols-[1fr_auto] lg:items-end lg:p-7">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E7EFE6] bg-[#F3F8F1] px-4 py-2 text-xs font-black uppercase tracking-[0.16em] text-[#063D27]">
                <UsersRound className="h-4 w-4" />
                Admin · Data Siswa
              </div>

              <h1 className="mt-5 max-w-3xl text-3xl font-black tracking-tight text-[#063D27] sm:text-4xl">
                Kelola Siswa
              </h1>

              <p className="mt-3 max-w-2xl text-sm font-medium leading-7 text-slate-500 sm:text-base">
                Kelola data siswa,
                filter kelas, dan akun
                orang tua dari satu
                halaman.
              </p>

              <p className="mt-2 text-xs font-bold text-[#80868B]">
                {
                  parentAccountCandidateCount
                }{' '}
                siswa aktif belum
                memiliki akun orang tua.
                Password awal:{' '}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <ExportDocumentButtons
                title="Daftar Data Siswa CBS"
                subtitle={`Total tampil: ${totalSiswa} siswa (Aktif: ${totalAktif}, Nonaktif: ${totalNonaktif})`}
                filename="daftar-siswa-cbs"
                summary={[
                  { label: 'Total Siswa', value: String(totalSiswa) },
                  { label: 'Aktif', value: String(totalAktif) },
                  { label: 'Nonaktif', value: String(totalNonaktif) },
                ]}
                columns={[
                  { header: 'Kode', key: 'kode_siswa' },
                  { header: 'Nama Siswa', key: 'nama' },
                  { header: 'Kelas', key: 'kelas' },
                  { header: 'Jenis Kelas', key: 'jenis_kelas' },
                  { header: 'Biaya Awal', key: 'biaya_awal', align: 'right' },
                  { header: 'Tgl Bergabung', key: 'tanggal_bergabung' },
                  { header: 'Orang Tua', key: 'ortu' },
                  { header: 'Status', key: 'status' },
                  { header: 'Keterangan', key: 'keterangan' },
                ]}
                rows={siswaList.map((s) => ({
                  kode_siswa: s.kode_siswa || '-',
                  nama: s.nama,
                  kelas: s.kelas || '-',
                  jenis_kelas: s.jenis_kelas || '-',
                  biaya_awal: s.biaya_bimbel_awal != null ? `Rp${s.biaya_bimbel_awal.toLocaleString('id-ID')}` : '-',
                  tanggal_bergabung: s.tanggal_bergabung || '-',
                  ortu: s.ortu?.full_name || '-',
                  status: s.aktif ? 'Aktif' : 'Nonaktif',
                  keterangan: s.keterangan || '-',
                }))}
              />

              <GenerateParentAccountsButton
                candidateCount={
                  parentAccountCandidateCount
                }
              />

              <Link
                href="/admin/siswa/tambah"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#063D27] px-5 text-sm font-black text-white shadow-sm transition hover:bg-[#0B5738]"
              >
                <Plus className="h-4 w-4" />
                Tambah Siswa
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Siswa"
            value={totalSiswa}
            description="Sesuai filter saat ini"
            icon={
              <GraduationCap className="h-5 w-5" />
            }
          />

          <StatCard
            title="Siswa Aktif"
            value={totalAktif}
            description="Masih mengikuti bimbel"
            icon={
              <CheckCircle2 className="h-5 w-5" />
            }
          />

          <StatCard
            title="Nonaktif"
            value={totalNonaktif}
            description="Tidak aktif sementara"
            icon={
              <XCircle className="h-5 w-5" />
            }
          />

          <StatCard
            title="Kelas Terdata"
            value={totalKelas}
            description="Dari data yang tampil"
            icon={
              <School className="h-5 w-5" />
            }
          />
        </section>

        <section className="rounded-[28px] border border-[#E7EFE6] bg-white p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3F8F1] text-[#063D27]">
              <Filter className="h-5 w-5" />
            </div>

            <div>
              <h2 className="text-base font-black text-[#063D27]">
                Filter Siswa
              </h2>

              <p className="text-xs font-semibold text-slate-500">
                Cari nama, kode siswa,
                kelas, atau status siswa.
              </p>
            </div>
          </div>

          <form className="grid gap-3 lg:grid-cols-[1fr_190px_170px_auto] lg:items-end">
            <div>
              <label
                htmlFor="search"
                className="mb-2 block text-xs font-black uppercase tracking-[0.12em] text-slate-400"
              >
                Cari Siswa
              </label>

              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                <input
                  id="search"
                  name="search"
                  defaultValue={
                    params.search ?? ''
                  }
                  placeholder="Cari nama atau kode (mis. S043)..."
                  className="h-12 w-full rounded-full border border-[#DDE9DB] bg-[#FAFCF9] pl-11 pr-4 text-sm font-semibold text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#063D27] focus:bg-white focus:ring-4 focus:ring-[#063D27]/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="kelas"
                className="mb-2 block text-xs font-black uppercase tracking-[0.12em] text-slate-400"
              >
                Kelas
              </label>

              <select
                id="kelas"
                name="kelas"
                defaultValue={
                  params.kelas ?? ''
                }
                className="h-12 w-full rounded-full border border-[#DDE9DB] bg-[#FAFCF9] px-4 text-sm font-bold text-slate-700 outline-none transition focus:border-[#063D27] focus:bg-white focus:ring-4 focus:ring-[#063D27]/10"
              >
                <option value="">
                  Semua Kelas
                </option>

                {kelasOptions.map(
                  (kelas) => (
                    <option
                      key={kelas}
                      value={kelas}
                    >
                      {kelas}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="status"
                className="mb-2 block text-xs font-black uppercase tracking-[0.12em] text-slate-400"
              >
                Status
              </label>

              <select
                id="status"
                name="status"
                defaultValue={
                  params.status ?? ''
                }
                className="h-12 w-full rounded-full border border-[#DDE9DB] bg-[#FAFCF9] px-4 text-sm font-bold text-slate-700 outline-none transition focus:border-[#063D27] focus:bg-white focus:ring-4 focus:ring-[#063D27]/10"
              >
                <option value="">
                  Semua
                </option>

                <option value="aktif">
                  Aktif
                </option>

                <option value="nonaktif">
                  Nonaktif
                </option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:flex">
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#063D27] px-5 text-sm font-black text-white transition hover:bg-[#0B5738]"
              >
                <Search className="h-4 w-4" />
                Filter
              </button>

              <Link
                href="/admin/siswa"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-[#DDE9DB] bg-[#F3F8F1] px-5 text-sm font-black text-[#063D27] transition hover:bg-[#EAF3E8]"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </Link>
            </div>
          </form>
        </section>

        <section className="rounded-[28px] border border-[#E7EFE6] bg-white p-5">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-black text-[#063D27]">
                Daftar Siswa
              </h2>

              <p className="mt-1 text-sm font-semibold text-slate-500">
                Menampilkan{' '}
                <span className="font-black text-[#063D27]">
                  {siswaList.length}
                </span>{' '}
                siswa.
              </p>
            </div>

            <div className="rounded-full border border-[#E7EFE6] bg-[#FAFCF9] px-4 py-2 text-xs font-black text-slate-500">
              Klik detail untuk info
              tambahan
            </div>
          </div>

          <div className="hidden overflow-x-auto rounded-[24px] border border-[#EEF3EC] lg:block">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead>
                <tr className="bg-[#F3F8F1] text-xs uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-4 font-black">
                    Kode
                  </th>

                  <th className="px-4 py-4 font-black">
                    Nama
                  </th>

                  <th className="px-4 py-4 font-black">
                    Kelas
                  </th>

                  <th className="px-4 py-4 font-black">
                    Biaya Awal
                  </th>

                  <th className="px-4 py-4 font-black">
                    Tgl Bergabung
                  </th>

                  <th className="px-4 py-4 font-black">
                    Orang Tua
                  </th>

                  <th className="px-4 py-4 font-black">
                    Status
                  </th>

                  <th className="px-4 py-4 text-right font-black">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#F1F4F0]">
                {siswaList.length ===
                0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-12"
                    >
                      <EmptyState />
                    </td>
                  </tr>
                ) : (
                  siswaList.map(
                    (siswa) => (
                      <tr
                        key={siswa.id}
                        className="transition hover:bg-[#FAFCF9]"
                      >
                        <td className="px-4 py-4">
                          {siswa.kode_siswa ? (
                            <span className="inline-flex rounded-lg bg-[#F3F8F1] px-2.5 py-1 text-xs font-black text-[#063D27] ring-1 ring-[#DDE9DB]">
                              {siswa.kode_siswa}
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-slate-400">
                              —
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={
                                siswa.nama
                              }
                            />

                            <div className="min-w-0">
                              <p className="font-black text-slate-800">
                                {siswa.nama}
                              </p>

                              <p className="mt-0.5 max-w-[240px] truncate text-xs font-semibold text-slate-400">
                                {siswa.keterangan ||
                                  siswa.sekolah ||
                                  '—'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 font-bold text-slate-600">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{siswa.kelas ?? '-'}</span>
                            {siswa.jenis_kelas && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                                {siswa.jenis_kelas}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 font-bold text-slate-700">
                          {siswa.biaya_bimbel_awal != null
                            ? `Rp${siswa.biaya_bimbel_awal.toLocaleString('id-ID')}`
                            : '—'}
                        </td>

                        <td className="px-4 py-4 font-semibold text-slate-500">
                          {siswa.tanggal_bergabung
                            ? formatTanggal(siswa.tanggal_bergabung)
                            : '—'}
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-bold text-slate-700">
                            {siswa.ortu
                              ?.full_name ??
                              '-'}
                          </p>

                          <p className="mt-0.5 text-xs font-semibold text-slate-400">
                            {siswa.ortu
                              ?.phone ??
                              '-'}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <StatusBadge
                            aktif={Boolean(
                              siswa.aktif,
                            )}
                          />
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-2">
                            {!siswa.ortu_id && (
                              <GenerateSingleParentAccountButton
                                siswaId={siswa.id}
                                namaSiswa={siswa.nama}
                              />
                            )}

                            <Link
                              href={`/admin/siswa/${siswa.id}`}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#DDE9DB] bg-white px-3 text-xs font-black text-[#063D27] transition hover:bg-[#F3F8F1]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Link>

                            <DeleteButton
                              id={
                                siswa.id
                              }
                              nama={
                                siswa.nama
                              }
                            />
                          </div>
                        </td>
                      </tr>
                    ),
                  )
                )}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 lg:hidden">
            {siswaList.length === 0 ? (
              <EmptyState />
            ) : (
              siswaList.map(
                (siswa) => (
                  <article
                    key={siswa.id}
                    className="rounded-[24px] border border-[#EEF3EC] bg-[#FAFCF9] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <Avatar
                        name={siswa.nama}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {siswa.kode_siswa && (
                            <span className="rounded-md bg-[#F3F8F1] px-2 py-0.5 text-[11px] font-black text-[#063D27] ring-1 ring-[#DDE9DB]">
                              {siswa.kode_siswa}
                            </span>
                          )}
                          <h3 className="font-black text-slate-800">
                            {siswa.nama}
                          </h3>

                          <StatusBadge
                            aktif={Boolean(
                              siswa.aktif,
                            )}
                          />
                        </div>

                        <p className="mt-1 text-sm font-bold text-slate-500">
                          {siswa.kelas ??
                            '-'}{' '}
                          {siswa.jenis_kelas ? `· ${siswa.jenis_kelas} ` : ''}
                          ·{' '}
                          {siswa.sekolah ??
                            '-'}
                        </p>
                      </div>
                    </div>

                    <details className="group mt-4">
                      <summary className="cursor-pointer rounded-2xl border border-[#E7EFE6] bg-white px-4 py-3 text-sm font-black text-[#063D27] outline-none transition group-open:bg-[#F3F8F1]">
                        Detail siswa
                      </summary>

                      <div className="mt-3 grid gap-3 rounded-2xl border border-[#EEF3EC] bg-white p-4 text-sm">
                        <InfoRow
                          icon={
                            <UserRound className="h-4 w-4" />
                          }
                          label="Orang tua"
                          value={
                            siswa.ortu
                              ?.full_name ??
                            '-'
                          }
                          sub={
                            siswa.ortu
                              ?.phone ??
                            '-'
                          }
                        />

                        <InfoRow
                          icon={
                            <CalendarDays className="h-4 w-4" />
                          }
                          label="Tanggal bergabung"
                          value={
                            siswa.tanggal_bergabung
                              ? formatTanggal(siswa.tanggal_bergabung)
                              : siswa.created_at
                                ? formatTanggal(
                                    siswa.created_at,
                                  )
                                : '-'
                          }
                        />

                        {siswa.biaya_bimbel_awal != null && (
                          <InfoRow
                            icon={<GraduationCap className="h-4 w-4" />}
                            label="Biaya bimbel awal"
                            value={`Rp${siswa.biaya_bimbel_awal.toLocaleString('id-ID')}`}
                          />
                        )}

                        <InfoRow
                          icon={
                            <School className="h-4 w-4" />
                          }
                          label="Alamat"
                          value={
                            siswa.alamat ??
                            '-'
                          }
                        />
                      </div>
                    </details>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {!siswa.ortu_id && (
                        <GenerateSingleParentAccountButton
                          siswaId={siswa.id}
                          namaSiswa={siswa.nama}
                        />
                      )}

                      <Link
                        href={`/admin/siswa/${siswa.id}`}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[#063D27] text-sm font-black text-white transition hover:bg-[#0B5738]"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Link>

                      <DeleteButton
                        id={siswa.id}
                        nama={siswa.nama}
                      />
                    </div>
                  </article>
                ),
              )
            )}
          </div>
        </section>
      </div>
    </main>
  )
}

function StatCard({
  title,
  value,
  description,
  icon,
}: {
  title: string
  value: number
  description: string
  icon: ReactNode
}) {
  return (
    <article className="rounded-[26px] border border-[#E7EFE6] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-400">
            {title}
          </p>

          <h2 className="mt-3 text-3xl font-black tracking-tight text-[#063D27]">
            {value}
          </h2>

          <p className="mt-1 text-sm font-semibold text-slate-500">
            {description}
          </p>
        </div>

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F8F1] text-[#063D27]">
          {icon}
        </div>
      </div>
    </article>
  )
}

function Avatar({
  name,
}: {
  name: string
}) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF8E6] text-sm font-black text-[#063D27] ring-1 ring-[#F0E5BE]">
      {getInitials(name)}
    </div>
  )
}

function StatusBadge({
  aktif,
}: {
  aktif: boolean
}) {
  if (aktif) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF3] px-3 py-1 text-xs font-black text-[#027A48]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Aktif
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3F2] px-3 py-1 text-xs font-black text-[#B42318]">
      <XCircle className="h-3.5 w-3.5" />
      Nonaktif
    </span>
  )
}

function InfoRow({
  icon,
  label,
  value,
  sub,
}: {
  icon: ReactNode
  label: string
  value: string
  sub?: string
}) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#F3F8F1] text-[#063D27]">
        {icon}
      </div>

      <div>
        <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-400">
          {label}
        </p>

        <p className="mt-1 font-bold text-slate-700">
          {value}
        </p>

        {sub && (
          <p className="mt-0.5 text-xs font-semibold text-slate-400">
            {sub}
          </p>
        )}
      </div>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="rounded-[24px] border border-dashed border-[#DDE9DB] bg-[#FAFCF9] px-5 py-10 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#F3F8F1] text-[#063D27]">
        <GraduationCap className="h-7 w-7" />
      </div>

      <h3 className="mt-4 text-base font-black text-[#063D27]">
        Belum ada data siswa
      </h3>

      <p className="mx-auto mt-2 max-w-md text-sm font-medium leading-6 text-slate-500">
        Tambahkan siswa baru atau
        ubah filter kalau data belum
        muncul.
      </p>

      <Link
        href="/admin/siswa/tambah"
        className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#063D27] px-5 text-sm font-black text-white transition hover:bg-[#0B5738]"
      >
        <Plus className="h-4 w-4" />
        Tambah Siswa
      </Link>
    </div>
  )
}

function getInitials(
  name?: string | null,
) {
  if (!name) {
    return '?'
  }

  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}