'use client'

import { Compass } from 'lucide-react'

export type RadarAxisPoint = {
  key: string
  label: string
  score: number
}

export default function SubjectRadarChart({
  title,
  subtitle,
  axes,
}: {
  title: string
  subtitle: string
  axes: RadarAxisPoint[]
}) {
  if (axes.length < 3) return null

  const size = 340
  const cx = size / 2
  const cy = size / 2
  const maxRadius = 104
  const levels = [1, 2, 3, 4]
  const count = axes.length

  const pointAt = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2
    const r = (Math.min(4, Math.max(0, value)) / 4) * maxRadius
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      angle,
    }
  }

  const polygonForLevel = (level: number) =>
    axes
      .map((_, i) => {
        const p = pointAt(i, level)
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
      })
      .join(' ')

  const dataCoords = axes.map((axis, i) => ({
    ...axis,
    ...pointAt(i, axis.score),
  }))

  const dataPolygon = dataCoords
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ')

  return (
    <section className="print-section rounded-2xl border border-emerald-100 bg-white p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <Compass size={18} />
        </div>
        <div>
          <h3 className="text-lg font-black text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
        <div className="flex justify-center">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="h-auto w-full max-w-[340px]"
            role="img"
            aria-label={title}
          >
            {levels.map((level) => (
              <polygon
                key={level}
                points={polygonForLevel(level)}
                fill={level === 4 ? '#F8FAF7' : 'none'}
                stroke="#CBD5E1"
                strokeDasharray={level < 4 ? '3 3' : undefined}
                strokeWidth="1"
              />
            ))}

            {axes.map((_, i) => {
              const outer = pointAt(i, 4)
              return (
                <line
                  key={i}
                  x1={cx}
                  y1={cy}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              )
            })}

            {levels.map((level) => {
              const p = pointAt(0, level)
              return (
                <text
                  key={`lvl-${level}`}
                  x={p.x + 6}
                  y={p.y + 3}
                  fontSize="10"
                  fontWeight="700"
                  fill="#94A3B8"
                >
                  {level}
                </text>
              )
            })}

            <polygon
              points={dataPolygon}
              fill="#10B981"
              fillOpacity="0.22"
              stroke="#059669"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />

            {dataCoords.map((c) => {
              const labelPos = pointAt(
                axes.findIndex((a) => a.key === c.key),
                4.75
              )
              const cos = Math.cos(c.angle)
              const anchor =
                cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle'
              const shortLabel =
                c.label.length > 16 ? `${c.label.slice(0, 15)}…` : c.label

              return (
                <g key={c.key}>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="4.5"
                    fill="#063D27"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    textAnchor={anchor}
                    dominantBaseline="central"
                    fontSize="11"
                    fontWeight="700"
                    fill="#334155"
                  >
                    {shortLabel}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>

        <div className="space-y-2.5">
          {axes.map((axis) => (
            <div
              key={axis.key}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-[#F8FAF7] px-3.5 py-2.5 text-sm"
            >
              <span className="font-semibold text-slate-700">{axis.label}</span>
              <span className="font-black text-emerald-800">
                {axis.score.toFixed(2)} <span className="text-xs font-semibold text-slate-400">/ 4</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
