import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

export type RaporIndikator = {
  siswa_id: string
  bulan: number
  tahun: number
  mapel: string
  kode_indikator: string
  nama_indikator: string
  jumlah_observasi: number
  rata_rata_skor: number
  skor_minimum: number
  skor_maksimum: number
}

type GenerateRaporParams = {
  namaSiswa: string
  bulan: number
  tahun: number
  mapelPeriode: string[]
  data: RaporIndikator[]
}

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const MAPEL: Record<string, string> = {
  ind: 'Bahasa Indonesia',
  indonesia: 'Bahasa Indonesia',
  matematika: 'Matematika',
  mat: 'Matematika',
  inggris: 'Bahasa Inggris',
  english: 'Bahasa Inggris',
  membaca: 'Membaca',
  ipa: 'Ilmu Pengetahuan Alam',
  ips: 'Ilmu Pengetahuan Sosial',
  arab: 'Bahasa Arab',
  calistung: 'Calistung',
  lainnya: 'Lainnya',
}

function namaMapel(value: string) {
  const key = value.trim().toLowerCase()
  return MAPEL[key] || value.trim().replace(/\b\w/g, (c) => c.toUpperCase())
}

function rataRata(rows: RaporIndikator[]) {
  const total = rows.reduce(
    (sum, row) => sum + Number(row.rata_rata_skor || 0) * Number(row.jumlah_observasi || 0),
    0,
  )
  const observasi = rows.reduce((sum, row) => sum + Number(row.jumlah_observasi || 0), 0)
  return observasi ? total / observasi : 0
}

function interpretasi(score: number) {
  if (score >= 3.5) return 'Sangat Baik'
  if (score >= 2.5) return 'Baik'
  if (score >= 1.5) return 'Mulai Berkembang'
  return 'Perlu Pendampingan'
}

function addHeader(doc: jsPDF, title: string, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth()
  doc.setFillColor(6, 61, 39)
  doc.rect(0, 0, pageWidth, 31, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(19)
  doc.text('CBS', 15, 13)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text('LEARNING PROGRESS REPORT', 15, 20)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(title, pageWidth - 15, 13, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(subtitle, pageWidth - 15, 20, { align: 'right' })
  doc.setTextColor(30, 41, 59)
}

function addFooter(doc: jsPDF) {
  const pages = doc.getNumberOfPages()
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setDrawColor(210, 220, 214)
    doc.line(15, height - 15, width - 15, height - 15)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text('CBS | Laporan perkembangan belajar', 15, height - 9)
    doc.text(`Halaman ${page} dari ${pages}`, width - 15, height - 9, { align: 'right' })
  }
}

function addScoreChart(doc: jsPDF, rows: RaporIndikator[], startY: number) {
  const pageWidth = doc.internal.pageSize.getWidth()
  const left = 15
  const chartWidth = pageWidth - 30
  let y = startY

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(15, 23, 42)
  doc.text('Grafik capaian indikator (skala 1–4)', left, y)
  y += 9

  const visibleRows = rows.slice(0, 18)
  const labelWidth = 83
  const barWidth = chartWidth - labelWidth - 20

  visibleRows.forEach((row) => {
    const score = Math.max(0, Math.min(4, Number(row.rata_rata_skor || 0)))
    const label = `${namaMapel(row.mapel)} - ${row.nama_indikator}`
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(51, 65, 85)
    const lines = doc.splitTextToSize(label, labelWidth - 3)
    doc.text(lines.slice(0, 2), left, y + 3)

    const barX = left + labelWidth
    doc.setFillColor(232, 239, 234)
    doc.roundedRect(barX, y - 1, barWidth, 5, 1.5, 1.5, 'F')
    doc.setFillColor(8, 116, 72)
    if (score > 0) doc.roundedRect(barX, y - 1, (barWidth * score) / 4, 5, 1.5, 1.5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(6, 61, 39)
    doc.text(score.toFixed(2), pageWidth - 15, y + 3, { align: 'right' })
    y += Math.max(9, lines.length * 4 + 3)
  })

  if (rows.length > visibleRows.length) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(`Grafik menampilkan 18 indikator pertama dari ${rows.length} indikator. Rincian lengkap tersedia pada tabel.`, left, y + 2)
    y += 7
  }
  return y
}

export function downloadRaporPDF({
  namaSiswa,
  bulan,
  tahun,
  mapelPeriode,
  data,
}: GenerateRaporParams) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const periode = `${BULAN[bulan - 1] || '-'} ${tahun}`
  const mapelGroups = mapelPeriode.map((mapel) => ({
    mapel,
    rows: data.filter((row) => row.mapel.trim().toLowerCase() === mapel.trim().toLowerCase()),
  }))
  const totalObservasi = data.reduce((sum, row) => sum + Number(row.jumlah_observasi || 0), 0)
  const avg = rataRata(data)

  // Halaman 1: identitas dan ringkasan eksekutif.
  addHeader(doc, 'RAPOR PERKEMBANGAN BELAJAR', periode)
  let y = 42
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(6, 61, 39)
  doc.text('IDENTITAS SISWA', 15, y)
  y += 7

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    margin: { left: 15, right: 15 },
    head: [['Keterangan', 'Informasi']],
    body: [
      ['Nama siswa', namaSiswa || 'Siswa'],
      ['Periode laporan', periode],
      ['Program', 'Bimbingan belajar CBS'],
    ],
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: [51, 65, 85] },
    headStyles: { fillColor: [6, 61, 39], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 48, fontStyle: 'bold' } },
  })
  y = (doc as any).lastAutoTable.finalY + 10

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(6, 61, 39)
  doc.text('RINGKASAN PERKEMBANGAN', 15, y)
  y += 7

  const cards = [
    { label: 'Rata-rata skor', value: totalObservasi ? `${avg.toFixed(2)} / 4` : 'Belum dinilai' },
    { label: 'Mata pelajaran', value: `${mapelPeriode.length}` },
    { label: 'Total observasi', value: `${totalObservasi}` },
  ]
  const cardGap = 4
  const cardWidth = (width - 30 - cardGap * 2) / 3
  cards.forEach((card, index) => {
    const x = 15 + index * (cardWidth + cardGap)
    doc.setDrawColor(205, 220, 210)
    doc.setFillColor(244, 249, 245)
    doc.roundedRect(x, y, cardWidth, 20, 2, 2, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(card.label, x + 4, y + 7)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(6, 61, 39)
    doc.text(card.value, x + 4, y + 15)
  })
  y += 29

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(6, 61, 39)
  doc.text('REKAPITULASI MATA PELAJARAN', 15, y)
  y += 4
  autoTable(doc, {
    startY: y,
    theme: 'striped',
    margin: { left: 15, right: 15 },
    head: [['Mata pelajaran', 'Indikator dinilai', 'Observasi', 'Rata-rata']],
    body: mapelGroups.map(({ mapel, rows }) => {
      const obs = rows.reduce((sum, row) => sum + Number(row.jumlah_observasi || 0), 0)
      return [
        namaMapel(mapel),
        `${rows.length}`,
        `${obs}`,
        obs ? `${rataRata(rows).toFixed(2)} / 4` : 'Belum dinilai',
      ]
    }),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [6, 61, 39], textColor: 255 },
    columnStyles: { 0: { cellWidth: 75 }, 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' } },
  })

  // Halaman grafik terpisah agar grafik tetap terbaca pada laporan panjang.
  if (data.length) {
    doc.addPage()
    addHeader(doc, 'GRAFIK CAPAIAN', periode)
    addScoreChart(doc, data, 43)
  }

  // Rincian penilaian: setiap mapel dan seluruh indikator yang benar-benar dinilai.
  doc.addPage()
  addHeader(doc, 'RINCIAN PENILAIAN', periode)
  let detailY = 42

  mapelGroups.forEach(({ mapel, rows }) => {
    if (detailY > height - 48) {
      doc.addPage()
      addHeader(doc, 'RINCIAN PENILAIAN', periode)
      detailY = 42
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(6, 61, 39)
    doc.text(namaMapel(mapel), 15, detailY)
    detailY += 3

    if (!rows.length) {
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8)
      doc.setTextColor(120, 120, 120)
      doc.text('Belum ada indikator yang dinilai pada periode ini.', 15, detailY + 5)
      detailY += 13
      return
    }

    autoTable(doc, {
      startY: detailY,
      theme: 'grid',
      margin: { left: 15, right: 15 },
      head: [['Indikator', 'Jumlah observasi', 'Rata-rata', 'Rentang', 'Interpretasi']],
      body: rows.map((row) => {
        const score = Number(row.rata_rata_skor || 0)
        return [
          row.nama_indikator,
          `${row.jumlah_observasi}`,
          `${score.toFixed(2)} / 4`,
          `${row.skor_minimum}–${row.skor_maksimum}`,
          interpretasi(score),
        ]
      }),
      styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2.5, overflow: 'linebreak' },
      headStyles: { fillColor: [6, 61, 39], textColor: 255, fontSize: 7 },
      columnStyles: {
        0: { cellWidth: 57 },
        1: { cellWidth: 27, halign: 'center' },
        2: { cellWidth: 25, halign: 'center' },
        3: { cellWidth: 22, halign: 'center' },
        4: { cellWidth: 'auto' },
      },
      didDrawPage: () => {
        // Header is drawn after pagination below by addFooter; table remains native PDF text.
      },
    })
    detailY = (doc as any).lastAutoTable.finalY + 10
  })

  // Panduan skala dan ruang evaluasi; tidak membuat rekomendasi otomatis yang tidak didukung data.
  if (detailY > height - 75) {
    doc.addPage()
    addHeader(doc, 'CATATAN LAPORAN', periode)
    detailY = 43
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(6, 61, 39)
  doc.text('PANDUAN SKALA PENILAIAN', 15, detailY)
  detailY += 7
  autoTable(doc, {
    startY: detailY,
    theme: 'grid',
    margin: { left: 15, right: 15 },
    head: [['Skor', 'Keterangan']],
    body: [
      ['1', 'Perlu Pendampingan'],
      ['2', 'Mulai Berkembang'],
      ['3', 'Baik'],
      ['4', 'Sangat Baik'],
    ],
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 61, 39], textColor: 255 },
    columnStyles: { 0: { cellWidth: 20, halign: 'center' } },
  })
  detailY = (doc as any).lastAutoTable.finalY + 12

  if (detailY > height - 65) {
    doc.addPage()
    addHeader(doc, 'PENGESAHAN LAPORAN', periode)
    detailY = 45
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  const note = 'Penilaian disusun berdasarkan observasi indikator yang tercatat pada sesi pembelajaran dalam periode laporan. Indikator yang tidak muncul pada data penilaian tidak diberi skor.'
  doc.text(doc.splitTextToSize(note, width - 30), 15, detailY)
  detailY += 25

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(30, 41, 59)
  doc.text('Orang Tua / Wali', 38, detailY)
  doc.text('Tentor CBS', width - 38, detailY, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text('(................................)', 38, detailY + 25, { align: 'center' })
  doc.text('(................................)', width - 38, detailY + 25, { align: 'center' })

  addFooter(doc)
  const safeName = (namaSiswa || 'Siswa').trim().replace(/[^a-zA-Z0-9_-]+/g, '_')
  doc.save(`Rapor_CBS_${safeName}_${BULAN[bulan - 1] || bulan}_${tahun}.pdf`)
}
