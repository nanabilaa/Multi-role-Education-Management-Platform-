import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import FinanceReportsClient from './FinanceReportsClient'

export default async function FinanceReportsPage() {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') redirect('/unauthorized')
  const year = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(new Date()))
  return <FinanceReportsClient initialYear={year} />
}
