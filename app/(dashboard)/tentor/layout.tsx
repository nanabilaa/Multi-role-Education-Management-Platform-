import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleContext } from '@/lib/authz'
import RoleSwitcher from '@/components/RoleSwitcher'
import TentorSidebar from '@/components/tentor/TentorSidebar'
import MobileLogoutButton from '@/components/ortu/MobileLogoutButton'
import {
  CalendarDays,
  Gamepad2,
  Home,
  UserRound,
  Wallet,
} from 'lucide-react'

export default async function TentorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const roleContext = await getRoleContext()
  if (!roleContext || !roleContext.roles.includes('tentor') || roleContext.activeRole !== 'tentor') {
    redirect('/unauthorized')
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7]">
      <div className="flex min-h-screen">
        <TentorSidebar roles={roleContext.roles} />

        <main className="min-w-0 flex-1 pb-20 md:pb-0">
          <div className="flex justify-end px-4 pt-3 md:hidden">
            <RoleSwitcher roles={roleContext.roles} activeRole="tentor" variant="light" />
          </div>
          {children}
        </main>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DDE9DB] bg-white/95 px-3 py-2 backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-6 gap-1">
          <MobileNavItem
            href="/tentor"
            label="Home"
            icon={<Home className="h-4 w-4" />}
          />

          <MobileNavItem
            href="/tentor/sesi"
            label="Sesi"
            icon={<CalendarDays className="h-4 w-4" />}
          />

          <MobileNavItem
            href="/tentor/games"
            label="Quiz & TO"
            icon={<Gamepad2 className="h-4 w-4" />}
          />

          <MobileNavItem
            href="/tentor/honor"
            label="Honor"
            icon={<Wallet className="h-4 w-4" />}
          />

          <MobileNavItem
            href="/tentor/profil"
            label="Profil"
            icon={<UserRound className="h-4 w-4" />}
          />
          <MobileLogoutButton />
        </div>
      </nav>
    </div>
  )
}

function MobileNavItem({
  href,
  label,
  icon,
}: {
  href: string
  label: string
  icon: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold text-slate-500 transition hover:bg-[#F3F8F1] hover:text-[#063D27]"
    >
      {icon}
      {label}
    </Link>
  )
}