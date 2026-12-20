export type ExportColumn = {
  header: string
  key: string
  align?: 'left' | 'right' | 'center'
}

export type ExportSummaryItem = {
  label: string
  value: string
}

export type ExportSection = {
  title: string
  subtitle?: string
  columns: ExportColumn[]
  rows: Record<string, string | number | null | undefined>[]
}

export type ExportDocumentOptions = {
  title: string
  subtitle?: string
  filename: string
  columns: ExportColumn[]
  rows: Record<string, string | number | null | undefined>[]
  summary?: ExportSummaryItem[]
  orientation?: 'portrait' | 'landscape'
  extraSections?: ExportSection[]
}

export async function exportTableToPdf({
  title,
  subtitle,
  filename,
  columns,
  rows,
  summary = [],
  orientation,
  extraSections = [],
}: ExportDocumentOptions) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const useLandscape = orientation ? orientation === 'landscape' : columns.length > 5
  const doc = new jsPDF({
    orientation: useLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14

  // Header CBS
  doc.setFillColor(6, 61, 39)
  doc.rect(0, 0, pageWidth, 24, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('BIMBEL CBS — DOKUMEN LAPORAN', marginX, 10.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(
    `Dicetak: ${new Date().toLocaleString('id-ID')}`,
    pageWidth - marginX,
    10.5,
    { align: 'right' }
  )

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text(title, marginX, 18.5, { maxWidth: pageWidth - marginX * 2 })

  let currentY = 30

  if (subtitle) {
    doc.setTextColor(71, 85, 105)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(subtitle, marginX, currentY, { maxWidth: pageWidth - marginX * 2 })
    currentY += 6
  }

  if (summary.length > 0) {
    const summaryText = summary.map((item) => `${item.label}: ${item.value}`).join('   |   ')
    doc.setFillColor(243, 248, 241)
    doc.setDrawColor(215, 224, 218)
    doc.roundedRect(marginX, currentY, pageWidth - marginX * 2, 10, 2, 2, 'FD')
    doc.setTextColor(6, 61, 39)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.text(summaryText, marginX + 3.5, currentY + 6.3, { maxWidth: pageWidth - marginX * 2 - 7 })
    currentY += 14
  }

  const head = [columns.map((col) => col.header)]
  const body = rows.map((row) =>
    columns.map((col) => {
      const val = row[col.key]
      return val === null || val === undefined || val === '' ? '-' : String(val)
    })
  )

  const columnStyles: Record<number, { halign?: 'left' | 'right' | 'center' }> = {}
  columns.forEach((col, idx) => {
    if (col.align) columnStyles[idx] = { halign: col.align }
  })

  autoTable(doc, {
    startY: currentY,
    head,
    body,
    theme: 'grid',
    margin: { left: marginX, right: marginX, bottom: 16 },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
      lineColor: [215, 224, 218],
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [6, 61, 39],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 247],
    },
    columnStyles,
  })

  for (const section of extraSections) {
    if (!section.rows || section.rows.length === 0) continue

    const prevY = (doc as any).lastAutoTable?.finalY ?? currentY
    let sectionY = prevY + 10
    if (sectionY > pageHeight - 36) {
      doc.addPage()
      sectionY = 18
    }

    doc.setTextColor(6, 61, 39)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.text(section.title, marginX, sectionY, { maxWidth: pageWidth - marginX * 2 })
    sectionY += 5

    if (section.subtitle) {
      doc.setTextColor(71, 85, 105)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.text(section.subtitle, marginX, sectionY, { maxWidth: pageWidth - marginX * 2 })
      sectionY += 5
    }

    const secColStyles: Record<number, { halign?: 'left' | 'right' | 'center' }> = {}
    section.columns.forEach((col, idx) => {
      if (col.align) secColStyles[idx] = { halign: col.align }
    })

    autoTable(doc, {
      startY: sectionY,
      head: [section.columns.map((col) => col.header)],
      body: section.rows.map((row) =>
        section.columns.map((col) => {
          const val = row[col.key]
          return val === null || val === undefined || val === '' ? '-' : String(val)
        })
      ),
      theme: 'grid',
      margin: { left: marginX, right: marginX, bottom: 16 },
      styles: {
        fontSize: 8,
        cellPadding: 2.4,
        textColor: [30, 41, 59],
        lineColor: [215, 224, 218],
        lineWidth: 0.2,
        overflow: 'linebreak',
        valign: 'middle',
      },
      headStyles: {
        fillColor: [6, 61, 39],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        valign: 'middle',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 247],
      },
      columnStyles: secColStyles,
    })
  }

  const totalPages = doc.getNumberOfPages()
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page)
    doc.setDrawColor(215, 224, 218)
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text('Bimbel CBS — Dokumen Laporan Resmi', marginX, pageHeight - 6)
    doc.text(`Halaman ${page} dari ${totalPages}`, pageWidth - marginX, pageHeight - 6, {
      align: 'right',
    })
  }

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
  doc.save(safeName)
}

export async function exportTableToExcel({
  title,
  subtitle,
  filename,
  columns,
  rows,
  summary = [],
  extraSections = [],
}: ExportDocumentOptions) {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Bimbel CBS'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Laporan')
  const colCount = Math.max(columns.length, 2)

  // Banner Header
  const bannerRow = sheet.addRow(['BIMBEL CBS — DOKUMEN LAPORAN'])
  sheet.mergeCells(bannerRow.number, 1, bannerRow.number, colCount)
  bannerRow.height = 26
  const bannerCell = bannerRow.getCell(1)
  bannerCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF063D27' } }
  bannerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

  // Title Row
  const titleRow = sheet.addRow([title])
  sheet.mergeCells(titleRow.number, 1, titleRow.number, colCount)
  titleRow.height = 22
  const titleCell = titleRow.getCell(1)
  titleCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } }
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F8F1' } }
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

  // Subtitle & Print Timestamp
  const metaText = [subtitle, `Dicetak: ${new Date().toLocaleString('id-ID')}`]
    .filter(Boolean)
    .join('   |   ')
  const metaRow = sheet.addRow([metaText])
  sheet.mergeCells(metaRow.number, 1, metaRow.number, colCount)
  metaRow.height = 18
  const metaCell = metaRow.getCell(1)
  metaCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } }
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

  sheet.addRow([])

  // Summary Block
  if (summary.length > 0) {
    const sumHeader = sheet.addRow(['RINGKASAN', 'NILAI'])
    sumHeader.height = 20
    sumHeader.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF063D27' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFE0' } }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFC5D6C3' } },
        bottom: { style: 'thin', color: { argb: 'FFC5D6C3' } },
        left: { style: 'thin', color: { argb: 'FFC5D6C3' } },
        right: { style: 'thin', color: { argb: 'FFC5D6C3' } },
      }
      cell.alignment = { vertical: 'middle', horizontal: 'left' }
    })

    for (const item of summary) {
      const sRow = sheet.addRow([item.label, item.value])
      sRow.height = 19
      sRow.eachCell((cell, colIdx) => {
        cell.font = { name: 'Calibri', size: 10, bold: colIdx === 2, color: { argb: 'FF1E293B' } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAF7' } }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFD9E4D8' } },
          bottom: { style: 'thin', color: { argb: 'FFD9E4D8' } },
          left: { style: 'thin', color: { argb: 'FFD9E4D8' } },
          right: { style: 'thin', color: { argb: 'FFD9E4D8' } },
        }
        cell.alignment = { vertical: 'middle', horizontal: 'left' }
      })
    }
    sheet.addRow([])
  }

  // Main Editable Excel Table
  const tableStartRow = sheet.rowCount + 1
  const tableRows = rows.map((row) =>
    columns.map((col) => {
      const val = row[col.key]
      return val === null || val === undefined || val === '' ? '-' : val
    })
  )

  sheet.addTable({
    name: 'TabelLaporanCBS',
    ref: `A${tableStartRow}`,
    headerRow: true,
    totalsRow: false,
    style: {
      theme: 'TableStyleMedium14',
      showRowStripes: true,
    },
    columns: columns.map((col) => ({
      name: col.header,
      filterButton: true,
    })),
    rows: tableRows.length > 0 ? tableRows : [columns.map(() => '-')],
  })

  // Style Table Header & Data Cells + Auto-fit Widths
  const headerRow = sheet.getRow(tableStartRow)
  headerRow.height = 24
  headerRow.eachCell((cell, idx) => {
    const col = columns[idx - 1]
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF063D27' } }
    cell.alignment = {
      vertical: 'middle',
      horizontal: col?.align || 'left',
      wrapText: true,
    }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF063D27' } },
      bottom: { style: 'thin', color: { argb: 'FF063D27' } },
      left: { style: 'thin', color: { argb: 'FF0B5738' } },
      right: { style: 'thin', color: { argb: 'FF0B5738' } },
    }
  })

  const maxDataRows = Math.max(tableRows.length, 1)
  for (let r = 1; r <= maxDataRows; r += 1) {
    const dataRow = sheet.getRow(tableStartRow + r)
    dataRow.height = 20
    dataRow.eachCell((cell, idx) => {
      const col = columns[idx - 1]
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } }
      cell.alignment = {
        vertical: 'middle',
        horizontal: col?.align || 'left',
        wrapText: true,
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
    })
  }

  // Freeze header row
  sheet.views = [{ state: 'frozen', ySplit: tableStartRow }]

  // Calculate optimal column widths
  columns.forEach((col, idx) => {
    let maxLen = col.header.length + 4
    for (const row of tableRows) {
      const cellStr = String(row[idx] ?? '')
      maxLen = Math.max(maxLen, Math.min(cellStr.length + 3, 45))
    }
    sheet.getColumn(idx + 1).width = Math.max(maxLen, 14)
  })

  for (const section of extraSections) {
    if (!section.rows || section.rows.length === 0) continue
    const safeTitle = section.title.slice(0, 31).replace(/[\\/*?:[\]]/g, '') || 'Detail'
    const extraSheet = workbook.addWorksheet(safeTitle)
    const secHead = extraSheet.addRow(section.columns.map((c) => c.header))
    secHead.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF063D27' } }
    })
    for (const r of section.rows) {
      extraSheet.addRow(
        section.columns.map((c) => {
          const v = r[c.key]
          return v === null || v === undefined || v === '' ? '-' : v
        })
      )
    }
    section.columns.forEach((col, idx) => {
      extraSheet.getColumn(idx + 1).width = Math.max(col.header.length + 4, 18)
    })
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  link.href = url
  link.download = safeName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
