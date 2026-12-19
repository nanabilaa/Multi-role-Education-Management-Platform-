import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { BeritaAcaraItem } from './types'

function formatTanggal(value: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function addHeader(
  doc: jsPDF,
  title: string,
  subtitle: string
) {
  const pageWidth = doc.internal.pageSize.getWidth()

  // Header band (CBS forest green)
  doc.setFillColor(6, 61, 39)
  doc.rect(0, 0, pageWidth, 28, 'F')

  // Top accent bar
  doc.setFillColor(11, 87, 56)
  doc.rect(0, 0, pageWidth, 3, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('CBS LEARNING CENTER', 14, 13)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(205, 230, 215)
  doc.text('DOKUMEN RESMI BERITA ACARA PEMBELAJARAN', 14, 21)

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(title, pageWidth - 14, 13, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(205, 230, 215)
  doc.text(subtitle, pageWidth - 14, 21, { align: 'right' })

  doc.setTextColor(30, 41, 59)
}

function addFooter(doc: jsPDF) {
  const pages = doc.getNumberOfPages()
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()

  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setDrawColor(210, 220, 214)
    doc.line(14, height - 12, width - 14, height - 12)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(
      'CBS Learning Center • Berita Acara Pembelajaran Sesi (A4 Landscape)',
      14,
      height - 6
    )
    doc.text(`Halaman ${page} dari ${pages}`, width - 14, height - 6, {
      align: 'right',
    })
  }
}

export function exportBeritaAcaraPDF(item: BeritaAcaraItem) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  })

  const width = doc.internal.pageSize.getWidth() // ~297 mm
  const height = doc.internal.pageSize.getHeight() // ~210 mm
  const tglStr = formatTanggal(item.tanggal)

  addHeader(
    doc,
    `BERITA ACARA: ${item.mapel || 'Bimbingan'}`,
    `Tanggal: ${tglStr} | Status: ${(item.status || 'selesai').toUpperCase()}`
  )

  // Session Summary Meta Box
  let y = 35
  doc.setFillColor(244, 249, 245)
  doc.setDrawColor(205, 220, 210)
  doc.roundedRect(14, y, width - 28, 16, 2, 2, 'FD')

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)

  const metaItems = [
    { label: 'Tentor', value: item.tentor_nama || '-' },
    { label: 'Mata Pelajaran', value: item.mapel || '-' },
    { label: 'Waktu / Durasi', value: `${item.jam_mulai?.slice(0, 5) || '-'} (${item.durasi ?? 0} menit)` },
    { label: 'Jumlah Siswa', value: `${item.siswa_list.length} Siswa` },
    { label: 'Status Sesi', value: (item.status || '-').toUpperCase() },
  ]

  const colW = (width - 28) / metaItems.length
  metaItems.forEach((m, idx) => {
    const startX = 16 + idx * colW
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(6, 61, 39)
    doc.text(m.label.toUpperCase(), startX, y + 6)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(30, 41, 59)
    doc.text(m.value, startX, y + 12)
  })

  y += 22

  // Table rows: 1 row per student in this session
  // Format: | Tanggal | Tentor | Mapel | Nama Siswa | Kelas | Materi | Kegiatan | Kelebihan | Kelemahan | Rekomendasi |
  const rows = item.siswa_list.length > 0
    ? item.siswa_list.map((s) => [
        tglStr,
        item.tentor_nama || '-',
        item.mapel || '-',
        s.nama_siswa || '-',
        s.kelas || '-',
        s.materi || '-',
        s.kegiatan || '-',
        s.kelebihan || '-',
        s.kelemahan || '-',
        s.rekomendasi || '-',
      ])
    : [
        [
          tglStr,
          item.tentor_nama || '-',
          item.mapel || '-',
          'Tidak ada data murid',
          '-',
          '-',
          '-',
          '-',
          '-',
          '-',
        ],
      ]

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    margin: { left: 14, right: 14 },
    head: [
      [
        'Tanggal',
        'Tentor',
        'Mapel',
        'Nama Siswa',
        'Kelas',
        'Materi',
        'Kegiatan',
        'Kelebihan',
        'Kelemahan',
        'Rekomendasi',
      ],
    ],
    body: rows,
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [6, 61, 39],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' }, // Tanggal
      1: { cellWidth: 26 },                  // Tentor
      2: { cellWidth: 22 },                  // Mapel
      3: { cellWidth: 27, fontStyle: 'bold' },// Nama Siswa
      4: { cellWidth: 16, halign: 'center' },// Kelas
      5: { cellWidth: 32 },                  // Materi
      6: { cellWidth: 38 },                  // Kegiatan
      7: { cellWidth: 28 },                  // Kelebihan
      8: { cellWidth: 28 },                  // Kelemahan
      9: { cellWidth: 28 },                  // Rekomendasi
    },
  })

  let finalY = (doc as any).lastAutoTable.finalY + 8

  // General notes if present
  if (item.catatan_umum && finalY < height - 50) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(6, 61, 39)
    doc.text('Catatan Umum Sesi:', 14, finalY)
    finalY += 4
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(71, 85, 105)
    const splitNote = doc.splitTextToSize(item.catatan_umum, width - 28)
    doc.text(splitNote, 14, finalY)
    finalY += splitNote.length * 3.5 + 4
  }

  // Signature Block
  if (finalY > height - 38) {
    doc.addPage()
    addHeader(doc, `BERITA ACARA: ${item.mapel || 'Bimbingan'}`, `Pengesahan`)
    finalY = 40
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(30, 41, 59)

  const sigCol1 = 50
  const sigCol2 = width - 50

  doc.text('Tentor Pengajar,', sigCol1, finalY + 6, { align: 'center' })
  doc.text('Pengelola / Admin CBS,', sigCol2, finalY + 6, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`(${item.tentor_nama || '................................'})`, sigCol1, finalY + 24, {
    align: 'center',
  })
  doc.text('(....................................)', sigCol2, finalY + 24, {
    align: 'center',
  })

  addFooter(doc)

  const safeMapel = (item.mapel || 'sesi').toLowerCase().replace(/[^a-z0-9]+/g, '_')
  const safeDate = (item.tanggal || 'tanggal').replace(/[^a-z0-9]+/g, '-')
  const safeId = item.sesi_id.slice(0, 6)
  doc.save(`Berita_Acara_CBS_${safeMapel}_${safeDate}_${safeId}.pdf`)
}

export function exportBatchBeritaAcaraPDF(
  items: BeritaAcaraItem[],
  batchTitle = 'Seluruh Berita Acara Pembelajaran',
  options?: {
    filename?: string
    tentorName?: string
  }
) {
  if (items.length === 0) return

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  })

  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()

  addHeader(doc, 'REKAPITULASI BERITA ACARA', batchTitle)

  // Flatten rows from all items
  const flatRows: string[][] = []
  for (const item of items) {
    const tgl = formatTanggal(item.tanggal)
    if (item.siswa_list.length === 0) {
      flatRows.push([
        tgl,
        item.tentor_nama || '-',
        item.mapel || '-',
        '-',
        '-',
        '-',
        item.catatan_umum || '-',
        '-',
        '-',
        '-',
      ])
    } else {
      for (const s of item.siswa_list) {
        flatRows.push([
          tgl,
          item.tentor_nama || '-',
          item.mapel || '-',
          s.nama_siswa || '-',
          s.kelas || '-',
          s.materi || '-',
          s.kegiatan || '-',
          s.kelebihan || '-',
          s.kelemahan || '-',
          s.rekomendasi || '-',
        ])
      }
    }
  }

  autoTable(doc, {
    startY: 35,
    theme: 'grid',
    margin: { left: 14, right: 14 },
    head: [
      [
        'Tanggal',
        'Tentor',
        'Mapel',
        'Nama Siswa',
        'Kelas',
        'Materi',
        'Kegiatan',
        'Kelebihan',
        'Kelemahan',
        'Rekomendasi',
      ],
    ],
    body: flatRows,
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [6, 61, 39],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' },
      1: { cellWidth: 26 },
      2: { cellWidth: 22 },
      3: { cellWidth: 27, fontStyle: 'bold' },
      4: { cellWidth: 16, halign: 'center' },
      5: { cellWidth: 32 },
      6: { cellWidth: 38 },
      7: { cellWidth: 28 },
      8: { cellWidth: 28 },
      9: { cellWidth: 28 },
    },
  })

  let finalY = (doc as any).lastAutoTable.finalY + 10
  if (finalY > height - 38) {
    doc.addPage()
    addHeader(doc, 'PENGESAHAN REKAPITULASI', 'Tanda Tangan')
    finalY = 40
  }

  const sigCol1 = 50
  const sigCol2 = width - 50

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(30, 41, 59)
  doc.text(options?.tentorName ? 'Tentor Pengajar,' : 'Perwakilan Tentor,', sigCol1, finalY + 6, { align: 'center' })
  doc.text('Pengelola / Admin CBS,', sigCol2, finalY + 6, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(
    `(${options?.tentorName || '....................................'})`,
    sigCol1,
    finalY + 24,
    { align: 'center' }
  )
  doc.text('(....................................)', sigCol2, finalY + 24, {
    align: 'center',
  })

  addFooter(doc)

  const dateStr = new Date().toISOString().slice(0, 10)
  const outName = options?.filename
    ? (options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`)
    : `Rekap_Berita_Acara_CBS_${dateStr}.pdf`
  doc.save(outName)
}
