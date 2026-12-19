import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import ImportPaymentsClient from './ImportPaymentsClient'
export default async function FinanceImportPaymentsPage(){const context=await getRoleContext();if(!context)redirect('/login');if(!context.roles.includes('finance')||context.activeRole!=='finance')redirect('/unauthorized');return <ImportPaymentsClient/>}
