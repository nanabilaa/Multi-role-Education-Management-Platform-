import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

type ResetMode =
  | 'jurnal'
  | 'spp'
  | 'transaksi'
  | 'games_attempts'
  | 'games'
  | 'operasional'
  | 'semua'

const ZERO_UUID =
  '00000000-0000-0000-0000-000000000000'

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL belum tersedia.'
    )
  }

  if (!key) {
    throw new Error(
      'SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY belum tersedia.'
    )
  }

  return createAdminClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

async function requireSuperadmin() {
  const sessionClient = await createServerClient()

  const {
    data: { user },
    error: userError,
  } = await sessionClient.auth.getUser()

  if (userError || !user) {
    return {
      response: NextResponse.json(
        { error: 'Silakan login kembali.' },
        { status: 401 }
      ),
    }
  }

  const admin = getAdminClient()

  const {
    data: profile,
    error: profileError,
  } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    return {
      response: NextResponse.json(
        {
          error:
            'Gagal memeriksa role: ' +
            profileError.message,
        },
        { status: 500 }
      ),
    }
  }

  if (
    String(profile?.role || '')
      .trim()
      .toLowerCase() !== 'superadmin'
  ) {
    return {
      response: NextResponse.json(
        {
          error:
            'Akses ditolak. Reset hanya dapat dijalankan superadmin.',
        },
        { status: 403 }
      ),
    }
  }

  return {
    admin,
    user,
  }
}

function isMissingTableOrBucketError(error: {
  code?: string
  message?: string
}) {
  const code = String(error?.code || '').toUpperCase()
  const message = String(error?.message || '').toLowerCase()
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    message.includes('could not find the table') ||
    message.includes('does not exist') ||
    message.includes('bucket not found')
  )
}

async function deleteAll(
  admin: ReturnType<typeof getAdminClient>,
  table: string,
  options?: {
    notNullColumn?: string
    ignoreMissing?: boolean
  }
) {
  const column = options?.notNullColumn || 'id'
  const { error } = await admin
    .from(table)
    .delete()
    .not(column, 'is', null)

  if (error) {
    if (options?.ignoreMissing && isMissingTableOrBucketError(error)) {
      return
    }
    throw new Error(
      `Gagal menghapus ${table}: ${error.message}`
    )
  }
}

async function listBucketFiles(
  admin: ReturnType<typeof getAdminClient>,
  bucket: string,
  prefix = ''
): Promise<string[]> {
  const { data, error } = await admin.storage
    .from(bucket)
    .list(prefix, { limit: 1000 })

  if (error) {
    if (isMissingTableOrBucketError(error)) {
      return []
    }
    throw new Error(
      `Gagal membaca bucket ${bucket}: ${error.message}`
    )
  }

  if (!data || data.length === 0) {
    return []
  }

  const paths: string[] = []
  for (const item of data) {
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name
    if (item.id === null) {
      const nested = await listBucketFiles(admin, bucket, fullPath)
      paths.push(...nested)
    } else {
      paths.push(fullPath)
    }
  }
  return paths
}

async function emptyBucket(
  admin: ReturnType<typeof getAdminClient>,
  bucket: string
) {
  const paths = await listBucketFiles(admin, bucket)
  const BATCH_SIZE = 100
  for (let i = 0; i < paths.length; i += BATCH_SIZE) {
    const batch = paths.slice(i, i + BATCH_SIZE)
    const { error } = await admin.storage.from(bucket).remove(batch)
    if (error && !isMissingTableOrBucketError(error)) {
      throw new Error(
        `Gagal menghapus file di bucket ${bucket}: ${error.message}`
      )
    }
  }
}

async function resetJurnal(
  admin: ReturnType<typeof getAdminClient>
) {
  await deleteAll(admin, 'jurnal_penilaian_indikator', { ignoreMissing: true })
  await deleteAll(admin, 'jurnal_siswa', { ignoreMissing: true })
  await deleteAll(admin, 'jurnal')
}

async function resetSpp(
  admin: ReturnType<typeof getAdminClient>
) {
  /*
   * URUTAN INI PENTING.
   *
   * Jangan hapus family_invoices lebih dulu.
   * spp.family_invoice_id memakai ON DELETE SET NULL.
   * Jika satu faktur keluarga dipakai beberapa row SPP dengan invoice_no
   * yang sama, SET NULL akan membuat row-row tersebut masuk ke partial
   * unique index spp_invoice_no_legacy_unique dan memicu duplicate key.
   *
   * Jadi:
   * 1. hapus transaksi pembayaran SPP
   * 2. hapus seluruh SPP
   * 3. baru hapus family_invoices
   *
   * Saat SPP dihapus, family_invoice_items.spp_id akan menjadi null
   * (ON DELETE SET NULL). Setelah itu header family invoice aman dihapus
   * dan item-nya ikut hilang lewat ON DELETE CASCADE.
   */

  const {
    error: transactionError,
  } = await admin
    .from('transaksi_dana')
    .delete()
    .eq('kategori', 'spp')

  if (transactionError) {
    throw new Error(
      'Gagal menghapus transaksi SPP: ' +
        transactionError.message
    )
  }

  await deleteAll(admin, 'payment_allocations', { ignoreMissing: true })
  await deleteAll(admin, 'student_bills', { ignoreMissing: true })
  await deleteAll(admin, 'spp')
  await deleteAll(admin, 'family_invoices')
}

async function resetTransaksi(
  admin: ReturnType<typeof getAdminClient>
) {
  await deleteAll(admin, 'payment_allocations', { ignoreMissing: true })
  await deleteAll(admin, 'finance_transactions', { ignoreMissing: true })
  await deleteAll(admin, 'transaksi_dana')
}

async function resetGamesAttempts(
  admin: ReturnType<typeof getAdminClient>
) {
  await deleteAll(admin, 'learning_game_attempts', { ignoreMissing: true })
}

async function resetGames(
  admin: ReturnType<typeof getAdminClient>
) {
  await emptyBucket(admin, 'learning-games')
  await deleteAll(admin, 'learning_game_attempts', { ignoreMissing: true })
  await deleteAll(admin, 'learning_game_items', { ignoreMissing: true })
  await deleteAll(admin, 'learning_games', { ignoreMissing: true })
}

async function resetOperasional(
  admin: ReturnType<typeof getAdminClient>
) {
  /*
   * URUTAN INI JUGA PENTING.
   *
   * transaksi_dana dihapus lebih dulu supaya tidak ada referensi ke SPP.
   * SPP dihapus sebelum family_invoices untuk menghindari
   * spp_invoice_no_legacy_unique seperti dijelaskan di resetSpp().
   */
  await deleteAll(admin, 'payment_allocations', { ignoreMissing: true })
  await deleteAll(admin, 'finance_transactions', { ignoreMissing: true })
  await deleteAll(admin, 'student_bills', { ignoreMissing: true })
  await deleteAll(admin, 'transaksi_dana')
  await deleteAll(admin, 'honor')
  await deleteAll(admin, 'jurnal_penilaian_indikator', { ignoreMissing: true })
  await deleteAll(admin, 'jurnal_siswa', { ignoreMissing: true })
  await deleteAll(admin, 'jurnal')
  await deleteAll(admin, 'sesi_siswa')
  await deleteAll(admin, 'sesi')
  await deleteAll(admin, 'learning_game_attempts', { ignoreMissing: true })
  await deleteAll(admin, 'spp')
  await deleteAll(admin, 'family_invoices')
}

async function resetSemua(
  admin: ReturnType<typeof getAdminClient>,
  currentUserId: string
) {
  const buckets = [
    'validasi-sesi',
    'soal-tugas-siswa',
    'learning-games',
    'profile-avatars',
  ]
  for (const bucket of buckets) {
    await emptyBucket(admin, bucket)
  }

  const tables: Array<{
    name: string
    notNullColumn?: string
    ignoreMissing?: boolean
  }> = [
    { name: 'learning_game_attempts', ignoreMissing: true },
    { name: 'learning_game_items', ignoreMissing: true },
    { name: 'learning_games', ignoreMissing: true },
    { name: 'jawaban_siswas', ignoreMissing: true },
    { name: 'pengerjaans', ignoreMissing: true },
    { name: 'soals', ignoreMissing: true },
    { name: 'latihan_soals', ignoreMissing: true },
    { name: 'jurnal_penilaian_indikator', ignoreMissing: true },
    { name: 'jurnal_siswa', ignoreMissing: true },
    { name: 'jurnal' },
    { name: 'perkembangan_indikator_mapel', ignoreMissing: true },
    { name: 'payment_allocations', ignoreMissing: true },
    { name: 'finance_transactions', ignoreMissing: true },
    { name: 'student_bills', ignoreMissing: true },
    { name: 'student_tariffs', ignoreMissing: true },
    { name: 'transaksi_dana' },
    { name: 'honor' },
    { name: 'sesi_siswa' },
    { name: 'sesi' },
    { name: 'family_invoice_items', ignoreMissing: true },
    { name: 'spp' },
    { name: 'family_invoices' },
    { name: 'finance_scenario_items', ignoreMissing: true },
    { name: 'finance_scenarios', ignoreMissing: true },
    { name: 'finance_targets', ignoreMissing: true },
    { name: 'finance_packages', ignoreMissing: true },
    { name: 'feedback_saran', ignoreMissing: true },
    { name: 'siswa' },
    { name: 'tentor_members', ignoreMissing: true },
    { name: 'app_settings', notNullColumn: 'key', ignoreMissing: true },
    { name: 'cbs_audit_logs', ignoreMissing: true },
  ]

  for (const table of tables) {
    await deleteAll(admin, table.name, {
      notNullColumn: table.notNullColumn,
      ignoreMissing: table.ignoreMissing,
    })
  }

  const { error: userRolesError } = await admin
    .from('user_roles')
    .delete()
    .neq('user_id', currentUserId)

  if (userRolesError && !isMissingTableOrBucketError(userRolesError)) {
    throw new Error(
      `Gagal menghapus user_roles: ${userRolesError.message}`
    )
  }

  const { error: profilesError } = await admin
    .from('profiles')
    .delete()
    .neq('id', currentUserId)

  if (profilesError) {
    throw new Error(
      `Gagal menghapus profiles: ${profilesError.message}`
    )
  }

  let page = 1
  const perPage = 1000
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage,
    })

    if (error) {
      throw new Error(
        `Gagal mengambil daftar akun auth: ${error.message}`
      )
    }

    const users = data?.users || []
    const toDelete = users.filter((u) => u.id !== currentUserId)

    for (const u of toDelete) {
      const { error: deleteUserError } =
        await admin.auth.admin.deleteUser(u.id)
      if (deleteUserError) {
        throw new Error(
          `Gagal menghapus akun ${u.email || u.id}: ${deleteUserError.message}`
        )
      }
    }

    if (users.length < perPage) {
      break
    }
    page += 1
  }
}

export async function POST(
  request: Request
) {
  try {
    const auth = await requireSuperadmin()

    if ('response' in auth) {
      return auth.response
    }

    const body = await request
      .json()
      .catch(() => ({}))

    const resetMode = String(
      body?.reset_mode || ''
    )
      .trim()
      .toLowerCase() as ResetMode

    if (
      ![
        'jurnal',
        'spp',
        'transaksi',
        'games_attempts',
        'games',
        'operasional',
        'semua',
      ].includes(resetMode)
    ) {
      return NextResponse.json(
        {
          error:
            'Mode reset tidak valid.',
        },
        { status: 400 }
      )
    }

    switch (resetMode) {
      case 'jurnal':
        await resetJurnal(auth.admin)
        break

      case 'spp':
        await resetSpp(auth.admin)
        break

      case 'transaksi':
        await resetTransaksi(auth.admin)
        break

      case 'games_attempts':
        await resetGamesAttempts(auth.admin)
        break

      case 'games':
        await resetGames(auth.admin)
        break

      case 'operasional':
        await resetOperasional(
          auth.admin
        )
        break

      case 'semua':
        await resetSemua(
          auth.admin,
          auth.user.id
        )
        break
    }

    const labels: Record<
      ResetMode,
      string
    > = {
      jurnal:
        'Seluruh jurnal berhasil direset.',
      spp:
        'SPP, pembayaran SPP, dan faktur keluarga berhasil direset.',
      transaksi:
        'Seluruh transaksi dana berhasil direset.',
      games_attempts:
        'Seluruh riwayat skor & leaderboard Quiz/TO berhasil direset.',
      games:
        'Seluruh data Quiz & TO, skor siswa, dan file game di storage berhasil direset.',
      operasional:
        'Data operasional berhasil direset. Akun dan data siswa tetap tersimpan.',
      semua:
        'Seluruh data sistem, akun pengguna, dan file storage berhasil dihapus total (kecuali akun superadmin yang sedang login).',
    }

    return NextResponse.json({
      ok: true,
      mode: resetMode,
      message: labels[resetMode],
    })
  } catch (error) {
    console.error(
      'SUPERADMIN RESET ERROR:',
      error
    )

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Reset gagal dijalankan.',
      },
      { status: 500 }
    )
  }
}
