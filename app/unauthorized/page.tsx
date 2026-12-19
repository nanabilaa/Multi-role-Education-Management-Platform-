import Link from 'next/link'

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-black uppercase tracking-widest text-emerald-800">
          CBS System
        </p>
        <h1 className="mt-4 text-2xl font-black text-slate-900">
          Akses tidak diizinkan
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Akun ini belum memiliki role atau izin untuk membuka halaman tersebut.
          Hubungi administrator CBS jika kamu merasa seharusnya memiliki akses.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-xl bg-[#063D27] px-5 py-3 text-sm font-bold text-white hover:bg-[#0B513B]"
        >
          Kembali ke login
        </Link>
      </section>
    </main>
  )
}
