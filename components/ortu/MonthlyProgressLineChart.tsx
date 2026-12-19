'use client'

import { TrendingUp } from 'lucide-react'

export type MonthlyTrendPoint = {
  month: number
  label: string
  avgScore: number | null
  observationCount: number
}

export type MapelOption = {
  value: string
  label: string
}

export default function MonthlyProgressLineChart({
  year,
  selectedMonth,
  points,
  mapelOptions,
  selectedMapel = 'all',
  onMapelChange,
}: {
  year: number
  selectedMonth: number
  points: MonthlyTrendPoint[]
  mapelOptions?: MapelOption[]
  selectedMapel?: string
  onMapelChange?: (value: string) => void
}) {
  const validPoints = points.filter((p) => p.avgScore !== null)
  if (validPoints.length === 0) return null

  const width = 760
  const height = 240
  const padLeft = 44
  const padRight = 24
  const padTop = 24
  const padBottom = 34
  const innerWidth = width - padLeft - padRight
  const innerHeight = height - padTop - padBottom

  const xForMonth = (month: number) =>
    padLeft + ((month - 1) / 11) * innerWidth

  const yForScore = (score: number) => {
    const clamped = Math.min(4, Math.max(0, score))
    return padTop + innerHeight - (clamped / 4) * innerHeight
  }

  const coords = validPoints.map((p) => ({
    ...p,
    x: xForMonth(p.month),
    y: yForScore(p.avgScore ?? 0),
  }))

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ')
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x},${padTop + innerHeight} ` +
        coords.map((c) => `L ${c.x},${c.y}`).join(' ') +
        ` L ${coords[coords.length - 1].x},${padTop + innerHeight} Z`
      : ''

  return (
    <section className="print-section rounded-2xl border border-emerald-100 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <TrendingUp size={18} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900">
              Tren Perkembangan Bulanan ({year})
            </h3>
            <p className="text-xs text-slate-500">
              Rata-rata skor indikator per bulan (skala 1–4). Bulan aktif ditandai lingkaran lebih besar.
            </p>
          </div>
        </div>
        {mapelOptions && mapelOptions.length > 1 && onMapelChange && (
          <select
            aria-label="Filter mata pelajaran grafik tren"
            value={selectedMapel}
            onChange={(e) => onMapelChange(e.target.value)}
            className="no-print rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {mapelOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto min-w-[560px] w-full"
          role="img"
          aria-label={`Grafik tren perkembangan bulanan tahun ${year}`}
        >
          <defs>
            <linearGradient id="cbsTrendFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[1, 2, 3, 4].map((tick) => {
            const y = yForScore(tick)
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  {tick}
                </text>
              </g>
            )
          })}

          <line
            x1={padLeft}
            y1={padTop + innerHeight}
            x2={width - padRight}
            y2={padTop + innerHeight}
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />

          {points.map((p) => {
            const x = xForMonth(p.month)
            const isSelected = p.month === selectedMonth
            return (
              <text
                key={p.month}
                x={x}
                y={height - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight={isSelected ? '800' : '600'}
                fill={isSelected ? '#063D27' : '#64748B'}
              >
                {p.label}
              </text>
            )
          })}

          {areaPath && <path d={areaPath} fill="url(#cbsTrendFill)" />}

          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="#059669"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={linePoints}
            />
          )}

          {coords.map((c) => {
            const isSelected = c.month === selectedMonth
            return (
              <g key={c.month}>
                {isSelected && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="10"
                    fill="#10B981"
                    fillOpacity="0.2"
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 6 : 4.5}
                  fill={isSelected ? '#063D27' : '#059669'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={c.x}
                  y={c.y - 11}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="#063D27"
                >
                  {(c.avgScore ?? 0).toFixed(2)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </section>
  )
}
