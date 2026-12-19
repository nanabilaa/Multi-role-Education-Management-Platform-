'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'

type LinkedChild = {
  id: string
  nama: string
  kode_siswa?: string | null
  kelas?: string | null
}

type ParentAccount = {
  id: string
  full_name: string | null
  login_code: string | null
  email?: string | null
  phone?: string | null
  child_count: number
  children?: LinkedChild[]
}

export default function ParentPasswordManager({
  accounts,
  unlinkedStudents = [],
}: {
  accounts: ParentAccount[]
  unlinkedStudents?: LinkedChild[]
}) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<'all' | 'linked' | 'unlinked'>('all')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null)
  const [targetName, setTargetName] = useState('')
  const [targetLoginCode, setTargetLoginCode] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null)

  // Create modal state
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createFullName, setCreateFullName] = useState('')
  const [createLoginCode, setCreateLoginCode] = useState('')
  const [createPhone, setCreatePhone] = useState('')
  const [createPassword, setCreatePassword] = useState('ortucbs123')
  const [createStudentIds, setCreateStudentIds] = useState<string[]>([])

  // Edit modal state
  const [editingAccount, setEditingAccount] = useState<ParentAccount | null>(null)
  const [editFullName, setEditFullName] = useState('')
  const [editLoginCode, setEditLoginCode] = useState('')
  const [editPhone, setEditPhone] = useState('')

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return accounts.filter((account) => {
      if (filterMode === 'linked' && account.child_count === 0) return false
      if (filterMode === 'unlinked' && account.child_count > 0) return false
      if (!keyword) return true

      const childText = (account.children ?? [])
        .map((c) => `${c.nama} ${c.kode_siswa ?? ''} ${c.kelas ?? ''}`)
        .join(' ')

      return `${account.full_name ?? ''} ${account.login_code ?? ''} ${account.email ?? ''} ${childText}`
        .toLowerCase()
        .includes(keyword)
    })
  }, [accounts, search, filterMode])

  function openCreateModal() {
    setError('')
    setNotice('')
    setCreateFullName('')
    setCreateLoginCode('')
    setCreatePhone('')
    setCreatePassword('ortucbs123')
    setCreateStudentIds([])
    setShowCreateModal(true)
  }

  function openEditModal(account: ParentAccount) {
    setError('')
    setNotice('')
    setEditingAccount(account)
    setEditFullName(account.full_name || '')
    setEditLoginCode(account.login_code || '')
    setEditPhone(account.phone || '')
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busyKey) return
    setBusyKey('create')
    setError('')
    setNotice('')

    try {
      const response = await fetch('/api/admin/parents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: createFullName,
          login_code: createLoginCode,
          phone: createPhone || null,
          password: createPassword || 'ortucbs123',
          studentIds: createStudentIds,
        }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload?.error || 'Gagal membuat akun orang tua.')
      }

      setShowCreateModal(false)
      setTargetName(payload.account.full_name)
      setTargetLoginCode(payload.account.login_code)
      setTemporaryPassword(payload.password)
      setNotice(`Akun orang tua "${payload.account.full_name}" berhasil dibuat.`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!editingAccount || busyKey) return
    setBusyKey(`edit:${editingAccount.id}`)
    setError('')
    setNotice('')

    try {
      const response = await fetch(
        `/api/admin/parents/${encodeURIComponent(editingAccount.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: editFullName,
            login_code: editLoginCode,
            phone: editPhone || null,
          }),
        }
      )
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload?.error || 'Gagal memperbarui akun orang tua.')
      }

      setEditingAccount(null)
      setNotice(`Akun "${editFullName}" berhasil diperbarui.`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleDelete(account: ParentAccount) {
    if (busyKey) return
    const name = account.full_name || account.login_code || 'akun ini'
    const confirmed = window.confirm(
      `Hapus permanen akun orang tua "${name}"?\n\nSiswa yang terhubung akan dilepas tautannya (data siswa tidak dihapus).`
    )
    if (!confirmed) return

    setBusyKey(`delete:${account.id}`)
    setError('')
    setNotice('')

    try {
      const response = await fetch(
        `/api/admin/parents/${encodeURIComponent(account.id)}`,
        { method: 'DELETE' }
      )
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload?.error || 'Gagal menghapus akun orang tua.')
      }

      setNotice(payload?.message || `Akun "${name}" berhasil dihapus.`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyKey(null)
    }
  }

  async function resetPassword(account: ParentAccount, mode: 'random' | 'default') {
    const name = account.full_name || account.login_code || 'akun orang tua'
    const confirmText =
      mode === 'default'
        ? `Reset password ${name} ke password default "ortucbs123"? Password lama akan langsung tidak berlaku.`
        : `Buat password acak sementara baru untuk ${name}? Password lama akan langsung tidak berlaku.`

    const confirmed = window.confirm(confirmText)
    if (!confirmed) return

    setBusyKey(`${account.id}:${mode}`)
    setError('')
    setNotice('')
    setTemporaryPassword(null)
    setCopied(false)

    try {
      const response = await fetch(
        `/api/admin/parents/${encodeURIComponent(account.id)}/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode }),
        }
      )
      const payload = (await response.json()) as {
        password?: string
        error?: string
      }

      if (!response.ok || !payload.password) {
        throw new Error(payload.error || 'Reset password gagal.')
      }

      setTargetName(name)
      setTargetLoginCode(account.login_code)
      setTemporaryPassword(payload.password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyKey(null)
    }
  }

  async function copyPassword() {
    if (!temporaryPassword) return
    const text = targetLoginCode
      ? `ID Login: ${targetLoginCode}\nPassword: ${temporaryPassword}`
      : temporaryPassword
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setError('Browser tidak mengizinkan penyalinan otomatis. Salin password secara manual.')
    }
  }

  async function copyLoginCode(account: ParentAccount) {
    if (!account.login_code) return
    try {
      await navigator.clipboard.writeText(account.login_code)
      setCopiedCodeId(account.id)
      setTimeout(() => {
        setCopiedCodeId((prev) => (prev === account.id ? null : prev))
      }, 1800)
    } catch {
      setError('Browser tidak mengizinkan penyalinan otomatis.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            Admin dapat menambah, mengubah, menghapus akun orang tua, serta mereset password ke{' '}
            <span className="font-bold">default (ortucbs123)</span> atau{' '}
            <span className="font-bold">password acak sementara</span>.
          </p>
        </div>
      </div>

      {temporaryPassword && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="text-sm font-bold text-emerald-900">
            Kredensial untuk {targetName}
            {targetLoginCode ? ` (${targetLoginCode})` : ''}
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <code className="min-w-0 flex-1 break-all rounded-xl border border-emerald-200 bg-white px-4 py-3 text-base font-bold text-slate-900">
              {temporaryPassword}
            </code>
            <button
              type="button"
              onClick={copyPassword}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-900"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Tersalin' : 'Salin ID & Password'}
            </button>
          </div>
        </section>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-black text-slate-900">Daftar Akun &amp; Kredensial Orang Tua</h2>
          <p className="text-sm text-slate-500">
            Menampilkan {filtered.length} dari {accounts.length} akun terdaftar
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-lg px-3 py-1.5 transition ${
                filterMode === 'all' ? 'bg-[#063D27] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('linked')}
              className={`rounded-lg px-3 py-1.5 transition ${
                filterMode === 'linked' ? 'bg-[#063D27] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Terhubung
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unlinked')}
              className={`rounded-lg px-3 py-1.5 transition ${
                filterMode === 'unlinked' ? 'bg-[#063D27] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Belum Ada Anak
            </button>
          </div>

          <label className="relative block w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari ortu, ID, nama anak..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-700"
            />
          </label>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#063D27] px-4 text-xs font-black text-white transition hover:bg-[#0B5738]"
          >
            <Plus className="h-4 w-4" />
            Tambah Akun Ortu
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada akun orang tua yang cocok.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((account) => {
              const isBusyDefault = busyKey === `${account.id}:default`
              const isBusyRandom = busyKey === `${account.id}:random`
              const isBusyDelete = busyKey === `delete:${account.id}`
              const children = account.children ?? []

              return (
                <div
                  key={account.id}
                  className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-bold text-slate-900">
                        {account.full_name || 'Nama orang tua belum diisi'}
                      </p>
                      {account.login_code && (
                        <button
                          type="button"
                          onClick={() => copyLoginCode(account)}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                          title="Salin ID Login"
                        >
                          {copiedCodeId === account.id ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {account.login_code}
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-slate-500">
                      Email Login:{' '}
                      <span className="font-medium text-slate-700">
                        {account.email ||
                          (account.login_code
                            ? `${account.login_code}@bimbelcbs.my.id`
                            : 'Belum tersedia')}
                      </span>
                      {account.phone ? ` · HP: ${account.phone}` : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                        <Users className="h-3.5 w-3.5" />
                        {account.child_count} anak:
                      </span>
                      {children.length === 0 ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                          Belum ada siswa terhubung
                        </span>
                      ) : (
                        children.map((child) => (
                          <span
                            key={child.id}
                            className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                          >
                            {child.kode_siswa ? `${child.kode_siswa} · ` : ''}
                            {child.nama}
                            {child.kelas ? ` (${child.kelas})` : ''}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(account)}
                      disabled={busyKey !== null}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      title="Edit akun"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => resetPassword(account, 'default')}
                      disabled={busyKey !== null}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#DDE9DB] bg-[#F8FAF7] px-3 py-2 text-xs font-bold text-[#063D27] transition hover:bg-[#F3F8F1] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isBusyDefault ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      {isBusyDefault ? 'Mereset...' : 'Reset Default'}
                    </button>

                    <button
                      type="button"
                      onClick={() => resetPassword(account, 'random')}
                      disabled={busyKey !== null}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#063D27] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#0B513B] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isBusyRandom ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      {isBusyRandom ? 'Memproses...' : 'Password Acak'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(account)}
                      disabled={busyKey !== null}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      title="Hapus akun"
                    >
                      {isBusyDelete ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Hapus
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal Tambah Akun Ortu */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">Tambah Akun Orang Tua</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600">
                  Nama Orang Tua *
                </label>
                <input
                  required
                  value={createFullName}
                  onChange={(e) => setCreateFullName(e.target.value)}
                  placeholder="Contoh: Ibu Siti Aminah"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-600">
                    ID Login *
                  </label>
                  <input
                    required
                    value={createLoginCode}
                    onChange={(e) => setCreateLoginCode(e.target.value.toLowerCase())}
                    placeholder="Contoh: cbs001cbs"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Huruf kecil, angka, titik, `_`, atau `-` (min 4 karakter).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600">
                    No. HP / WhatsApp
                  </label>
                  <input
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600">
                  Password Awal
                </label>
                <input
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="ortucbs123"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                />
              </div>

              {unlinkedStudents.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-600">
                    Tautkan ke Siswa (opsional)
                  </label>
                  <div className="mt-1 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
                    {unlinkedStudents.map((s) => {
                      const checked = createStudentIds.includes(s.id)
                      return (
                        <label
                          key={s.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setCreateStudentIds((prev) =>
                                e.target.checked
                                  ? [...prev, s.id]
                                  : prev.filter((id) => id !== s.id)
                              )
                            }}
                          />
                          <span>
                            {s.kode_siswa ? `${s.kode_siswa} · ` : ''}
                            {s.nama}
                            {s.kelas ? ` (${s.kelas})` : ''}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyKey === 'create'}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#063D27] px-5 text-xs font-black text-white hover:bg-[#0B5738] disabled:opacity-50"
              >
                {busyKey === 'create' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simpan Akun
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Edit Akun Ortu */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleEditSubmit}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">Edit Akun Orang Tua</h3>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600">
                  Nama Orang Tua *
                </label>
                <input
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600">
                  ID Login *
                </label>
                <input
                  required
                  value={editLoginCode}
                  onChange={(e) => setEditLoginCode(e.target.value.toLowerCase())}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Email login ikut diperbarui menjadi {editLoginCode || '...'}@bimbelcbs.my.id
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600">
                  No. HP / WhatsApp
                </label>
                <input
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyKey === `edit:${editingAccount.id}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#063D27] px-5 text-xs font-black text-white hover:bg-[#0B5738] disabled:opacity-50"
              >
                {busyKey === `edit:${editingAccount.id}` && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
