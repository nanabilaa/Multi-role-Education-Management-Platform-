
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

type UserRole =
  | 'superadmin'
  | 'admin'
  | 'finance'
  | 'tentor'
  | 'ortu'
  | 'siswa'

const SUPPORTED_ROLES: UserRole[] = [
  'superadmin',
  'admin',
  'finance',
  'tentor',
  'ortu',
  'siswa',
]

const ROLE_DASHBOARDS: Record<UserRole, string> = {
  superadmin: '/superadmin',
  admin: '/admin',
  finance: '/finance',
  tentor: '/tentor',
  ortu: '/ortu/dashboard',
  siswa: '/siswa',
}

const PUBLIC_ROUTES = [
  '/login',
  '/register',
  '/test-supabase',
  '/unauthorized',
]

function isSupportedRole(role: string): role is UserRole {
  return SUPPORTED_ROLES.includes(role as UserRole)
}

function isPathWithin(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`)
}

function isPublicRoute(pathname: string) {
  return PUBLIC_ROUTES.some((route) =>
    isPathWithin(pathname, route)
  )
}

function getRequiredRole(pathname: string): UserRole | null {
  const routes: [string, UserRole][] = [
    ['/superadmin', 'superadmin'],
    ['/admin', 'admin'],
    ['/finance', 'finance'],
    ['/tentor', 'tentor'],
    ['/ortu', 'ortu'],
    ['/siswa', 'siswa'],
  ]

  for (const [route, role] of routes) {
    if (isPathWithin(pathname, route)) return role
  }

  return null
}

function redirectWithCookies(
  url: URL,
  previousResponse: NextResponse
) {
  const redirectResponse = NextResponse.redirect(url)

  previousResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie)
  })

  return redirectResponse
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  let response = NextResponse.next({ request })

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.error('[Middleware] Supabase configuration missing')

    return new NextResponse('Authentication configuration unavailable', {
      status: 503,
    })
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },

        setAll(cookiesToSet) {
          // Perbarui cookie pada request
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value)
          })

          // Buat response baru dengan request yang sudah diperbarui
          response = NextResponse.next({ request })

          // Simpan cookie pada response browser
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    }
  )

  // 1. Verifikasi session
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) {
    const message = authError.message.toLowerCase()

    const missingSession =
      message.includes('auth session missing') ||
      message.includes('session_not_found')

    if (missingSession || !user) {
      if (isPublicRoute(pathname)) return response

      return redirectWithCookies(
        new URL('/login', request.url),
        response
      )
    }

    console.error('[Middleware] Auth error:', authError.message)

    return new NextResponse('Authentication verification failed', {
      status: 503,
    })
  }

  // 2. Pengguna belum login
  if (!user) {
    if (isPublicRoute(pathname)) return response

    return redirectWithCookies(
      new URL('/login', request.url),
      response
    )
  }

  // 3. Ambil profil dan role
  const [
    { data: profile, error: profileError },
    { data: rolesData, error: rolesError },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle(),

    supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id),
  ])

  if (profileError || rolesError) {
    console.error('[Middleware] Role query error:', {
      profileError: profileError?.message,
      rolesError: rolesError?.message,
    })

    return new NextResponse('Unable to verify user permissions', {
      status: 503,
    })
  }

  // 4. Normalisasi role
  const userRoles = Array.from(
    new Set(
      (rolesData ?? [])
        .map((item) =>
          typeof item.role === 'string'
            ? item.role.trim().toLowerCase()
            : ''
        )
        .filter(isSupportedRole)
    )
  )

  const profileRole =
    typeof profile?.role === 'string'
      ? profile.role.trim().toLowerCase()
      : ''

  // Superadmin ditetapkan melalui profiles.role dan selalu eksklusif.
  if (profileRole === 'superadmin') {
    userRoles.splice(0, userRoles.length, 'superadmin')
  } else {
    // Baris user_roles superadmin tidak boleh menaikkan hak akses akun biasa.
    const index = userRoles.indexOf('superadmin')
    if (index >= 0) userRoles.splice(index, 1)
    // Fallback hanya jika tidak ada role non-Superadmin yang tersisa.
    if (userRoles.length === 0 && isSupportedRole(profileRole) && profileRole !== 'superadmin') {
      userRoles.push(profileRole)
    }
  }

  // 5. Tidak memiliki role
  if (userRoles.length === 0) {
    if (pathname === '/unauthorized') return response

    return redirectWithCookies(
      new URL('/unauthorized', request.url),
      response
    )
  }

  // 6. Validasi role aktif
  const activeRoleCookie =
    request.cookies.get('active_role')?.value

  const activeRole =
    activeRoleCookie &&
    isSupportedRole(activeRoleCookie) &&
    userRoles.includes(activeRoleCookie)
      ? activeRoleCookie
      : null

  // 7. Penanganan role picker
  if (pathname === '/role-picker') {
    if (userRoles.length === 1) {
      return redirectWithCookies(
        new URL(ROLE_DASHBOARDS[userRoles[0]], request.url),
        response
      )
    }

    if (activeRole) {
      return redirectWithCookies(
        new URL(ROLE_DASHBOARDS[activeRole], request.url),
        response
      )
    }

    return response
  }

  // 8. Multi-role harus memilih role
  if (userRoles.length > 1 && !activeRole) {
    return redirectWithCookies(
      new URL('/role-picker', request.url),
      response
    )
  }

  // 9. Tentukan role yang sedang aktif
  const defaultRole =
    isSupportedRole(profileRole) &&
    userRoles.includes(profileRole)
      ? profileRole
      : userRoles[0]

  const currentRole = activeRole ?? defaultRole

  // 10. Root menuju dashboard
  if (pathname === '/') {
    return redirectWithCookies(
      new URL(ROLE_DASHBOARDS[currentRole], request.url),
      response
    )
  }

  // 11. Pengguna login tidak kembali ke login
  if (isPathWithin(pathname, '/login')) {
    return redirectWithCookies(
      new URL(ROLE_DASHBOARDS[currentRole], request.url),
      response
    )
  }

  // 12. Periksa hak akses halaman
  const requiredRole = getRequiredRole(pathname)

  if (requiredRole && !userRoles.includes(requiredRole)) {
    return redirectWithCookies(
      new URL('/unauthorized', request.url),
      response
    )
  }

  // 13. Pastikan halaman sesuai role aktif
  if (requiredRole && requiredRole !== currentRole) {
    return redirectWithCookies(
      new URL(ROLE_DASHBOARDS[currentRole], request.url),
      response
    )
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|images|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
