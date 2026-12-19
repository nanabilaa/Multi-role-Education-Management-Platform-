'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Gamepad2, Play, Trophy, UserRound } from 'lucide-react'

type Student = { id: string; nama: string; kelas: string | null }
type Game = {
  id: string
  title: string
  description: string | null
  subject: string | null
  class_level: string | null
  created_at: string
}

export default function GamesCatalog({ students, games }: { students: Student[]; games: Game[] }) {
  const [studentId, setStudentId] = useState(students.length === 1 ? students[0].id : '')

  const selectedStudent = useMemo(
    () => students.find((student) => student.id === studentId),
    [students, studentId]
  )

  if (students.length === 0) {
    return (
      <section className="rounded-3xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="font-black text-amber-950">Profil siswa belum terhubung</h2>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          Hubungi Admin CBS agar akun ini terhubung dengan data siswa. Setelah terhubung, siswa dapat mengerjakan Quiz &amp; TO dan masuk leaderboard.
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <UserRound className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h2 className="font-black text-slate-900">Pilih profil siswa</h2>
            <p className="mt-1 text-sm text-slate-500">
              Skor akan disimpan atas nama siswa yang dipilih, bukan atas nama akun login.
            </p>
            <select
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-600 sm:max-w-md"
            >
              <option value="">Pilih siswa</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.nama}{student.kelas ? ` · ${student.kelas}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900">Quiz &amp; TO tersedia</h2>
          <p className="mt-1 text-sm text-slate-500">{games.length} Quiz &amp; TO dapat dikerjakan.</p>
        </div>
        <Link
          href="/ortu/games/leaderboard"
          className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100"
        >
          <Trophy className="h-4 w-4" /> Leaderboard
        </Link>
      </div>

      {games.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Gamepad2 className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-bold text-slate-700">Belum ada Quiz &amp; TO yang tersedia</p>
          <p className="mt-1 text-sm text-slate-500">Tentor akan menambahkan Quiz &amp; TO di sini.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {games.map((game) => (
            <article key={game.id} className="flex flex-col rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
                <Gamepad2 className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-black text-slate-900">{game.title}</h3>
              <p className="mt-2 min-h-10 text-sm leading-6 text-slate-500">
                {game.description || 'Quiz & TO interaktif untuk latihan belajar.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {game.subject && <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{game.subject}</span>}
                {game.class_level && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{game.class_level}</span>}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <Link
                  href={selectedStudent ? `/ortu/games/${game.id}?studentId=${encodeURIComponent(selectedStudent.id)}` : '#'}
                  aria-disabled={!selectedStudent}
                  onClick={(event) => { if (!selectedStudent) event.preventDefault() }}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                    selectedStudent
                      ? 'bg-[#0B513B] text-white hover:bg-[#08432F]'
                      : 'cursor-not-allowed bg-slate-100 text-slate-400'
                  }`}
                >
                  <Play className="h-4 w-4" /> Mainkan
                </Link>
                {!selectedStudent && <p className="mt-2 text-center text-xs text-amber-700">Pilih profil siswa terlebih dahulu.</p>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
