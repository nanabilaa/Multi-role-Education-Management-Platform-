
'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  Loader2,
  Search,
  UserPlus,
  Users,
  Unlink,
} from 'lucide-react'

type ParentAccount = {
  id: string
  full_name: string | null
  login_code: string | null
}

type Student = {
  id: string
  nama: string
  kelas: string | null
  sekolah: string | null
  ortu_id: string | null
  aktif: boolean | null
}

export default function ParentFamilyManager({
  accounts,
  students,
}: {
  accounts: ParentAccount[]
  students: Student[]
}) {
  const [query, setQuery] = useState('')
  const [selectedParent, setSelectedParent] = useState(
    accounts[0]?.id ?? ''
  )

  useEffect(() => {
    if (accounts.length === 0) {
      if (selectedParent !== '') setSelectedParent('')
      return
    }
    if (!accounts.some((a) => a.id === selectedParent)) {
      setSelectedParent(accounts[0].id)
    }
  }, [accounts, selectedParent])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')

  const currentParent = accounts.find(
    (account) => account.id === selectedParent
  )

  const linked = students.filter(
    (student) => student.ortu_id === selectedParent
  )

  const keyword = query.trim().toLowerCase()

  const available = useMemo(
    () =>
      students.filter((student) => {
        if (!keyword) return true

        return `${student.nama} ${student.kelas ?? ''} ${
          student.sekolah ?? ''
        }`
          .toLowerCase()
          .includes(keyword)
      }),
    [students, keyword]
  )


async function changeMapping(
  student: Student,
  newParentId: string | null
) {
  const oldParent = accounts.find(
    (account) => account.id === student.ortu_id
  )

  const newParent = accounts.find(
    (account) => account.id === newParentId
  )

  if (!student.id) {
    setError('ID siswa tidak ditemukan.')
    return
  }

  if (newParentId && !newParent) {
    setError('Akun orang tua tujuan tidak ditemukan.')
    return
  }

  const action = !newParentId
    ? 'melepas hubungan siswa dari akun orang tua'
    : student.ortu_id
      ? 'memindahkan siswa ke akun orang tua lain'
      : 'menghubungkan siswa ke akun orang tua'

  const confirmed = window.confirm(
    `Konfirmasi ${action}?\n\n` +
    `Siswa: ${student.nama}\n` +
    `ID Siswa: ${student.id}\n` +
    `Dari: ${oldParent?.full_name ?? 'Belum terhubung'}\n` +
    `Ke: ${newParent?.full_name ?? 'Tidak ada'}\n\n` +
    'Data akademik dan keuangan tidak dihapus.'
  )

  if (!confirmed) return

  setBusy(true)
  setError('')
  setNotice('')

  try {
    console.log('[FAMILY MAPPING] Sending:', {
      studentId: student.id,
      parentId: newParentId,
      studentName: student.nama,
    })

    const response = await fetch(
      '/api/admin/family/mapping',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
        body: JSON.stringify({
          studentId: student.id,
          parentId: newParentId,
          reason: reason.trim() || null,
        }),
      }
    )

    const responseText = await response.text()

    console.log('[FAMILY MAPPING] HTTP:', response.status)
    console.log('[FAMILY MAPPING] Response:', responseText)

    let payload: any

    try {
      payload = JSON.parse(responseText)
    } catch {
      throw new Error(
        `Server mengembalikan respons bukan JSON. HTTP ${response.status}: ${responseText.slice(0, 300)}`
      )
    }

    if (!response.ok) {
      throw new Error(
        `${payload.error || 'Mapping gagal.'}` +
        `${payload.stage ? ` [${payload.stage}]` : ''}` +
        `${payload.code ? ` [${payload.code}]` : ''}`
      )
    }

    if (!payload.success) {
      throw new Error('Server belum mengonfirmasi mapping berhasil.')
    }

    setNotice(
      `Mapping ${student.nama} berhasil diperbarui. Memuat ulang data...`
    )

    window.location.reload()

  } catch (err) {
    console.error('[FAMILY MAPPING CLIENT ERROR]', err)

    setError(
      err instanceof Error
        ? `${err.name}: ${err.message}`
        : String(err)
    )
  } finally {
    setBusy(false)
  }
}

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-[#F5FAF6] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.14em] text-emerald-800">
              Family management
            </p>

            <h2 className="mt-1 text-xl font-black text-slate-900">
              Mapping anak ke akun orang tua
            </h2>

            <p className="mt-1 text-sm text-slate-600">
              Satu akun orang tua dapat memiliki beberapa anak.
              Perubahan tidak menghapus data akademik maupun keuangan.
            </p>
          </div>

          <div className="rounded-2xl bg-white px-4 py-3 text-center shadow-sm">
            <Users className="mx-auto h-5 w-5 text-emerald-800" />

            <p className="mt-1 text-xl font-black text-slate-900">
              {accounts.length}
            </p>

            <p className="text-xs text-slate-500">
              Akun ortu
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r sm:p-6">
          <label className="mb-2 block text-sm font-bold text-slate-700">
            Pilih akun orang tua
          </label>

          <select
            value={selectedParent}
            onChange={(event) =>
              setSelectedParent(event.target.value)
            }
            className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-700"
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {(account.full_name || 'Tanpa nama') +
                  ' — ' +
                  (account.login_code || 'tanpa ID login')}
              </option>
            ))}
          </select>

          {currentParent && (
            <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                Akun keluarga terpilih
              </p>

              <p className="mt-1 font-black text-slate-900">
                {currentParent.full_name || 'Nama belum diisi'}
              </p>

              <p className="mt-1 text-sm text-slate-600">
                ID Login: {currentParent.login_code || 'Belum tersedia'}
              </p>

              <p className="mt-3 text-sm font-bold text-emerald-900">
                {linked.length} siswa terhubung
              </p>
            </div>
          )}

          <div className="mt-5">
            <label className="mb-2 block text-sm font-bold text-slate-700">
              Alasan perubahan (opsional)
            </label>

            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Contoh: konfirmasi wali / koreksi data keluarga"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-700"
            />
          </div>

          <div className="mt-5">
            <h3 className="mb-3 text-sm font-black text-slate-900">
              Anak yang sudah terhubung
            </h3>

            {linked.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                Belum ada siswa yang terhubung ke akun ini.
              </p>
            ) : (
              <div className="space-y-2">
                {linked.map((student) => (
                  <div
                    key={student.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sm font-black text-emerald-800">
                      {student.nama.slice(0, 1).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {student.nama}
                      </p>

                      <p className="text-xs text-slate-500">
                        {student.kelas || '-'} · {student.sekolah || '-'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        changeMapping(student, null)
                      }
                      title="Lepas hubungan"
                      className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    >
                      <Unlink className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-black text-slate-900">
                Cari dan mapping siswa
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Pilih siswa untuk ditambahkan atau dipindahkan ke akun terpilih.
              </p>
            </div>

            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
              {students.length} siswa
            </span>
          </div>

          <label className="relative mt-4 block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama siswa, kelas, atau sekolah"
              className="h-11 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-700"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </p>
          )}

          {notice && (
            <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {notice}
            </p>
          )}

          <div className="mt-4 max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {available.map((student) => {
              const parent = accounts.find(
                (account) => account.id === student.ortu_id
              )

              const isLinkedHere =
                student.ortu_id === selectedParent

              return (
                <div
                  key={student.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-black text-slate-700">
                    {student.nama.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {student.nama}
                    </p>

                    <p className="truncate text-xs text-slate-500">
                      {student.kelas || '-'} ·{' '}
                      {parent?.full_name ||
                        (student.ortu_id
                          ? 'Akun orang tua tidak ditemukan'
                          : 'Belum terhubung')}
                    </p>
                  </div>

                  {isLinkedHere ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-800">
                      <Check className="h-3.5 w-3.5" />
                      Terhubung
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !selectedParent}
                      onClick={() =>
                        changeMapping(student, selectedParent)
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#063D27] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B513B] disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : student.ortu_id ? (
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}

                      {student.ortu_id ? 'Pindahkan' : 'Hubungkan'}
                    </button>
                  )}
                </div>
              )
            })}

            {available.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
                Siswa tidak ditemukan.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

