import type { SupabaseClient } from '@supabase/supabase-js'

export type SyncedTentorAccount = {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  role: string | null
}

/**
 * Mengambil seluruh akun tentor secara tersinkron dari `profiles` (role = 'tentor')
 * maupun `user_roles` (role = 'tentor'), tanpa duplikasi.
 */
export async function getSyncedTentorAccounts(
  client: SupabaseClient
): Promise<{ data: SyncedTentorAccount[]; error: string | null }> {
  const [profileRes, roleRes] = await Promise.all([
    client
      .from('profiles')
      .select('id, full_name, email, phone, role')
      .eq('role', 'tentor')
      .order('full_name', { ascending: true }),
    client
      .from('user_roles')
      .select('user_id')
      .eq('role', 'tentor'),
  ])

  const firstError = profileRes.error?.message || roleRes.error?.message
  if (firstError) {
    return { data: [], error: firstError }
  }

  const tentorMap = new Map<string, SyncedTentorAccount>()
  for (const row of (profileRes.data ?? []) as SyncedTentorAccount[]) {
    if (row.id) tentorMap.set(row.id, row)
  }

  const missingIds = Array.from(
    new Set(
      (roleRes.data ?? [])
        .map((r: any) => String(r?.user_id || '').trim())
        .filter((id) => Boolean(id) && !tentorMap.has(id))
    )
  )

  if (missingIds.length > 0) {
    const { data: extraProfiles, error: extraError } = await client
      .from('profiles')
      .select('id, full_name, email, phone, role')
      .in('id', missingIds)
      .order('full_name', { ascending: true })

    if (extraError) {
      return { data: [], error: extraError.message }
    }

    for (const row of (extraProfiles ?? []) as SyncedTentorAccount[]) {
      if (row.id && !tentorMap.has(row.id)) {
        tentorMap.set(row.id, row)
      }
    }
  }

  const merged = Array.from(tentorMap.values()).sort((a, b) =>
    (a.full_name ?? '').localeCompare(b.full_name ?? '', 'id')
  )

  return { data: merged, error: null }
}
