'use client'

import { useState } from 'react'
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react'
import {
  exportTableToExcel,
  exportTableToPdf,
  type ExportColumn,
  type ExportSection,
  type ExportSummaryItem,
} from '@/lib/export-document'

export default function ExportDocumentButtons({
  title,
  subtitle,
  filename,
  columns,
  rows,
  summary,
  orientation,
  extraSections,
  compact = false,
}: {
  title: string
  subtitle?: string
  filename: string
  columns: ExportColumn[]
  rows: Record<string, string | number | null | undefined>[]
  summary?: ExportSummaryItem[]
  orientation?: 'portrait' | 'landscape'
  extraSections?: ExportSection[]
  compact?: boolean
}) {
  const [busy, setBusy] = useState<'pdf' | 'excel' | null>(null)

  async function handlePdf() {
    if (busy || rows.length === 0) return
    setBusy('pdf')
    try {
      await exportTableToPdf({ title, subtitle, filename, columns, rows, summary, orientation, extraSections })
    } finally {
      setBusy(null)
    }
  }

  async function handleExcel() {
    if (busy || rows.length === 0) return
    setBusy('excel')
    try {
      await exportTableToExcel({ title, subtitle, filename, columns, rows, summary, extraSections })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handlePdf}
        disabled={Boolean(busy) || rows.length === 0}
        className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#063D27] font-bold text-white transition hover:bg-[#0B5738] disabled:cursor-not-allowed disabled:opacity-45 ${
          compact ? 'h-9 px-3.5 text-xs' : 'h-11 px-4 text-xs sm:text-sm'
        }`}
      >
        {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
        {busy === 'pdf' ? 'Membuat PDF...' : 'Download PDF'}
      </button>

      <button
        type="button"
        onClick={handleExcel}
        disabled={Boolean(busy) || rows.length === 0}
        className={`inline-flex items-center justify-center gap-2 rounded-full border border-[#DDE9DB] bg-white font-bold text-[#063D27] transition hover:bg-[#F3F8F1] disabled:cursor-not-allowed disabled:opacity-45 ${
          compact ? 'h-9 px-3.5 text-xs' : 'h-11 px-4 text-xs sm:text-sm'
        }`}
      >
        {busy === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
        {busy === 'excel' ? 'Membuat Excel...' : 'Download Excel'}
      </button>
    </div>
  )
}
