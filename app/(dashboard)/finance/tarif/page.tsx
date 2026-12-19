import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import TariffClient from './TariffClient'

export default async function FinanceTariffPage() {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') redirect('/unauthorized')

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit',
  }).formatToParts(new Date())
  const month = Number(parts.find((part) => part.type === 'month')?.value)
  const year = Number(parts.find((part) => part.type === 'year')?.value)
  return <TariffClient initialMonth={month} initialYear={year} />
}
