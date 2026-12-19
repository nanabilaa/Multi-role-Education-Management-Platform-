import type { SupabaseClient } from '@supabase/supabase-js'

function formatChildrenNames(names: string[]): string {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} dan ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, dan ${names[names.length - 1]}`
}

/**
 * Synchronize a parent account's display name (profiles.full_name, auth user_metadata,
 * and auto-generated siswa.nama_ortu) based on all children currently linked to it.
 */
export async function syncParentDisplayName(
  adminClient: SupabaseClient,
  parentId: string
): Promise<string | null> {
  const [{ data: profile }, { data: children }] = await Promise.all([
    adminClient
      .from('profiles')
      .select('id, full_name, role')
      .eq('id', parentId)
      .maybeSingle(),
    adminClient
      .from('siswa')
      .select('id, nama, nama_ortu')
      .eq('ortu_id', parentId)
      .order('nama', { ascending: true }),
  ])

  if (!profile) return null
  if (String(profile.role || '').trim().toLowerCase() !== 'ortu') {
    return profile.full_name ?? null
  }

  const childList = (children ?? []).filter((c) => Boolean(c.nama?.trim()))
  if (childList.length === 0) {
    return profile.full_name ?? null
  }

  const currentName = (profile.full_name || '').trim()
  const isAutoParentName =
    !currentName || /^orang\s*tua\b/i.test(currentName)

  // Only auto-rename if it's empty or follows the "Orang Tua ..." naming convention
  if (!isAutoParentName) {
    return currentName
  }

  const childNames = childList.map((c) => c.nama!.trim())
  const syncedName = `Orang Tua ${formatChildrenNames(childNames)}`

  if (syncedName !== currentName) {
    await Promise.all([
      adminClient
        .from('profiles')
        .update({
          full_name: syncedName,
          updated_at: new Date().toISOString(),
        })
        .eq('id', parentId),
      adminClient.auth.admin.updateUserById(parentId, {
        user_metadata: { full_name: syncedName },
      }),
    ])
  }

  // Keep auto-generated siswa.nama_ortu in sync for linked children
  const autoStudentIds = childList
    .filter((c) => !c.nama_ortu?.trim() || /^orang\s*tua\b/i.test(c.nama_ortu.trim()))
    .map((c) => c.id)

  if (autoStudentIds.length > 0) {
    await adminClient
      .from('siswa')
      .update({ nama_ortu: syncedName })
      .in('id', autoStudentIds)
  }

  return syncedName
}
