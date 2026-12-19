import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BarChart3, CreditCard, FileUp, LayoutDashboard, ReceiptText, Tags } from 'lucide-react'
import { getRoleContext } from '@/lib/authz'
import RoleSwitcher from '@/components/RoleSwitcher'

const navigation = [
  { href: '/finance', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/finance/transaksi', label: 'Pemasukan & Pengeluaran', icon: ReceiptText },
  { href: '/finance/pembayaran', label: 'Pembayaran & Tagihan', icon: CreditCard },
  { href: '/finance/tarif', label: 'Tarif & Generate Tagihan', icon: Tags },
  { href: '/finance/import-siswa', label: 'Import Siswa', icon: FileUp },
  { href: '/finance/import-pembayaran', label: 'Import Pembayaran', icon: FileUp },
  { href: '/finance/laporan', label: 'Laporan Keuangan', icon: BarChart3 },
]

export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') redirect('/unauthorized')

  return (
    <div className="min-h-screen bg-[#F7F9F6]">
      <header className="sticky top-0 z-30 border-b border-[#E4EBE2] bg-white">
        <div className="mx-auto flex min-h-[68px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
          <div>
            <p className="text-sm font-black text-[#063D27]">CBS Finance</p>
            <p className="text-xs text-slate-500">Financial management workspace</p>
          </div>
          <RoleSwitcher roles={context.roles} activeRole="finance" variant="light" />
        </div>
        <nav aria-label="Navigasi Finance" className="border-t border-slate-100">
          <div className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-4 py-2 sm:px-8">
            {navigation.map((item) => {
              const Icon = item.icon
              return (
                <Link key={item.href} href={item.href} className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-[#063D27]">
                  <Icon className="h-4 w-4" />{item.label}
                </Link>
              )
            })}
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  )
}
