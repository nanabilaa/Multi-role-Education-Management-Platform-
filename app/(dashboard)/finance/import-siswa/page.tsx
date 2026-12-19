import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import ImportStudentsClient from './ImportStudentsClient'

export default async function FinanceImportStudentsPage() {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') redirect('/unauthorized')
  return <ImportStudentsClient />
}
