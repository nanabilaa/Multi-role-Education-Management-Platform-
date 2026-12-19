// app/api/tentor/jurnal-siswa/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendNotifications } from '@/lib/notifications'

export const dynamic = 'force-dynamic'

const BUCKET = 'soal-tugas-siswa'
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_REQUEST_BYTES = 8 * 1024 * 1024
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Input = {
  sesiSiswaId?: unknown
  siswaId?: unknown
  sesiId?: unknown
  jurnalId?: unknown
  catatan?: unknown
  fotoFile?: unknown
  fotoPathLama?: unknown // Legacy client field; intentionally not trusted.
  intent?: unknown
}

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

function detectImage(bytes: Buffer): { mime: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' }
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { mime: 'image/png', ext: 'png' }
  }
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' }
  }
  return null
}

function parseImage(value: string): { data: Buffer; mime: string; ext: string } | null {
  // Accept current client formats: plain base64 and data:image/...;base64,...
  const match = value.match(/^(?:data:image\/(?:jpeg|jpg|png|webp);base64,)?([A-Za-z0-9+/]+={0,2})$/)
  if (!match) return null
  const encoded = match[1]
  if (!encoded || encoded.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4) return null
  const data = Buffer.from(encoded, 'base64')
  if (data.length === 0 || data.length > MAX_IMAGE_BYTES) return null
  const format = detectImage(data)
  return format ? { data, ...format } : null
}

function ownedPath(path: string | null, userId: string): path is string {
  return !!path && path.startsWith(`${userId}/`) && !path.includes('..')
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: auth, error: authError } = await supabase.auth.getUser()
    if (authError || !auth.user) return fail('Unauthorized', 401)
    const userId = auth.user.id

    const contentLength = Number(request.headers.get('content-length') ?? '0')
    if (contentLength > MAX_REQUEST_BYTES) return fail('Request terlalu besar', 413)

    let body: Input
    try {
      body = (await request.json()) as Input
    } catch {
      return fail('JSON tidak valid', 400)
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('JSON tidak valid', 400)
    const { sesiSiswaId, siswaId, sesiId, jurnalId, fotoFile, intent } = body
    if (!isUuid(sesiSiswaId) || !isUuid(siswaId) || !isUuid(sesiId)) {
      return fail('ID sesi atau siswa tidak valid', 400)
    }
    if (jurnalId != null && !isUuid(jurnalId)) return fail('ID jurnal tidak valid', 400)
    if (intent != null && intent !== 'save' && intent !== 'close') return fail('Aksi tidak valid', 400)
    if (typeof body.catatan !== 'string' && body.catatan != null) return fail('Catatan tidak valid', 400)
    if (typeof body.catatan === 'string' && body.catatan.length > 10000) return fail('Catatan terlalu panjang', 400)
    if (fotoFile != null && typeof fotoFile !== 'string') return fail('Foto tidak valid', 400)

    const { data: sesi, error: sesiError } = await supabase
      .from('sesi').select('id, tentor_id, status')
      .eq('id', sesiId).eq('tentor_id', userId).maybeSingle()
    if (sesiError) return fail('Gagal memeriksa sesi', 500)
    if (!sesi) return fail('Sesi tidak ditemukan atau akses ditolak', 403)
    if (!['terjadwal', 'berlangsung'].includes(String(sesi.status ?? '').toLowerCase())) {
      return fail('Sesi tidak dapat diedit', 409)
    }
    // Legacy 'close' value is accepted for compatibility; this endpoint only saves work.
    // It does not change session status.

    const { data: relasi, error: relasiError } = await supabase
      .from('sesi_siswa').select('id, sesi_id, siswa_id')
      .eq('id', sesiSiswaId).eq('sesi_id', sesiId).eq('siswa_id', siswaId).maybeSingle()
    if (relasiError) return fail('Gagal memeriksa siswa', 500)
    if (!relasi) return fail('Siswa tidak terdaftar pada sesi', 403)

    const { data: existingJurnal, error: jurnalError } = await supabase
      .from('jurnal').select('id').eq('sesi_id', sesiId).maybeSingle()
    if (jurnalError) return fail('Gagal memeriksa jurnal', 500)
    if (jurnalId && existingJurnal && jurnalId !== existingJurnal.id) return fail('Jurnal tidak sesuai sesi', 403)
    if (jurnalId && !existingJurnal) return fail('Jurnal tidak ditemukan', 404)

    let jurnalUuid: string
    if (existingJurnal) {
      jurnalUuid = existingJurnal.id
    } else {
      const { data: created, error: insertError } = await supabase
        .from('jurnal').insert({ sesi_id: sesiId, tentor_id: userId, materi: '-' })
        .select('id').single()
      if (insertError || !created) {
        // Concurrent first saves may create the journal through another request.
        const { data: raced } = await supabase.from('jurnal')
          .select('id').eq('sesi_id', sesiId).maybeSingle()
        if (!raced) return fail('Gagal membuat jurnal', 500)
        jurnalUuid = raced.id
      } else {
        jurnalUuid = created.id
      }
    }

    const { data: existingWork, error: workError } = await supabase
      .from('jurnal_siswa').select('id, soal_tugas_url, soal_tugas_path')
      .eq('jurnal_id', jurnalUuid).eq('sesi_siswa_id', sesiSiswaId).maybeSingle()
    if (workError) return fail('Gagal memeriksa foto sebelumnya', 500)

    let fotoUrl: string | null = existingWork?.soal_tugas_url ?? null
    let fotoPath: string | null = existingWork?.soal_tugas_path ?? null
    let newPath: string | null = null
    if (typeof fotoFile === 'string' && fotoFile.length > 0) {
      const image = parseImage(fotoFile)
      if (!image) return fail('Foto harus JPG, PNG, atau WebP, maksimal 5 MB', 400)
      newPath = `${userId}/${sesiId}/${siswaId}/${crypto.randomUUID()}.${image.ext}`
      const { error: uploadError } = await supabase.storage.from(BUCKET)
        .upload(newPath, image.data, { contentType: image.mime, upsert: false })
      if (uploadError) {
        console.error('[JURNAL SISWA UPLOAD]', uploadError)
        return fail('Gagal mengunggah foto', 500)
      }
      fotoPath = newPath
      // Compatibility with existing public-bucket UI. Never use this field to authorize access.
      fotoUrl = supabase.storage.from(BUCKET).getPublicUrl(newPath).data.publicUrl
    }

    const { data: saved, error: saveError } = await supabase
      .from('jurnal_siswa').upsert({
        sesi_siswa_id: sesiSiswaId,
        jurnal_id: jurnalUuid,
        soal_tugas_url: fotoUrl,
        soal_tugas_path: fotoPath,
        catatan: typeof body.catatan === 'string' ? body.catatan.trim() || null : null,
      }, { onConflict: 'sesi_siswa_id,jurnal_id' }).select('id').single()

    if (saveError || !saved) {
      // Only remove the just-uploaded photo; don't destroy an existing photo.
      if (newPath) await supabase.storage.from(BUCKET).remove([newPath])
      console.error('[JURNAL SISWA SAVE]', saveError)
      return fail('Gagal menyimpan tugas siswa', 500)
    }

    // Remove previous photo only after DB save succeeds, and only when owned by this tutor.
    const oldPath = existingWork?.soal_tugas_path ?? null
    if (newPath && oldPath && oldPath !== newPath && ownedPath(oldPath, userId)) {
      const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([oldPath])
      if (cleanupError) console.error('[JURNAL SISWA CLEANUP]', cleanupError)
    }

    const admin = createAdminClient()
    const { data: siswaInfo } = await admin
      .from('siswa')
      .select('nama, ortu_id')
      .eq('id', siswaId)
      .maybeSingle()

    if (siswaInfo?.ortu_id) {
      const noteText =
        typeof body.catatan === 'string' && body.catatan.trim()
          ? `: ${body.catatan.trim().slice(0, 80)}`
          : '.'
      await sendNotifications([
        {
          userId: siswaInfo.ortu_id,
          title: 'Update Jurnal Belajar Anak',
          body: `${siswaInfo.nama} telah menyelesaikan sesi/tugas belajar${noteText}`,
          type: 'jurnal',
          link: '/ortu/jurnal',
        },
      ])
    }

    return NextResponse.json({ success: true, jurnalSiswaId: saved.id, fotoUrl, fotoPath })
  } catch (error) {
    console.error('[JURNAL SISWA POST]', error)
    return fail('Internal server error', 500)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: auth, error: authError } = await supabase.auth.getUser()
    if (authError || !auth.user) return fail('Unauthorized', 401)
    const userId = auth.user.id
    const jurnalSiswaId = new URL(request.url).searchParams.get('id')
    if (!isUuid(jurnalSiswaId)) return fail('ID jurnal siswa tidak valid', 400)

    const { data: work, error: workError } = await supabase
      .from('jurnal_siswa').select('id, jurnal_id, sesi_siswa_id, soal_tugas_path')
      .eq('id', jurnalSiswaId).maybeSingle()
    if (workError) return fail('Gagal memeriksa tugas siswa', 500)
    if (!work) return fail('Tugas siswa tidak ditemukan', 404)

    const { data: jurnal, error: jurnalError } = await supabase
      .from('jurnal').select('id, sesi_id')
      .eq('id', work.jurnal_id).maybeSingle()
    if (jurnalError) return fail('Gagal memeriksa jurnal', 500)
    if (!jurnal) return fail('Jurnal tidak ditemukan', 404)

    const { data: relasi, error: relasiError } = await supabase
      .from('sesi_siswa').select('id').eq('id', work.sesi_siswa_id)
      .eq('sesi_id', jurnal.sesi_id).maybeSingle()
    if (relasiError) return fail('Gagal memeriksa hubungan siswa', 500)
    if (!relasi) return fail('Hubungan siswa dan jurnal tidak sesuai', 403)

    const { data: sesi, error: sesiError } = await supabase
      .from('sesi').select('id, status').eq('id', jurnal.sesi_id)
      .eq('tentor_id', userId).maybeSingle()
    if (sesiError) return fail('Gagal memeriksa sesi', 500)
    if (!sesi) return fail('Akses ditolak', 403)
    if (!['terjadwal', 'berlangsung'].includes(String(sesi.status ?? '').toLowerCase())) {
      return fail('Sesi tidak dapat diedit', 409)
    }

    const { error: deleteError } = await supabase.from('jurnal_siswa')
      .delete().eq('id', jurnalSiswaId)
    if (deleteError) return fail('Gagal menghapus tugas siswa', 500)

    // This is best-effort cleanup. Never delete a storage path supplied by the client.
    if (ownedPath(work.soal_tugas_path, userId)) {
      const { error: cleanupError } = await supabase.storage.from(BUCKET)
        .remove([work.soal_tugas_path])
      if (cleanupError) console.error('[JURNAL SISWA DELETE CLEANUP]', cleanupError)
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[JURNAL SISWA DELETE]', error)
    return fail('Internal server error', 500)
  }
}
