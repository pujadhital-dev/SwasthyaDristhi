import { useEffect, useId, useRef, useState } from 'react'
import { formatDate } from '../../utils/format'
import { SERIES_COLORS } from './colors'

const PAD = { top: 16, right: 56, bottom: 28, left: 40 }

function niceTicks(min, max, count = 4) {
  const span = max - min || 1
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0)
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6))
  return ticks
}

/**
 * Small time-series line chart with a crosshair tooltip.
 * series: [{ name, values: [{ x: 'YYYY-MM-DD', y: number }] }]  (1–2 series, same dates)
 * target: optional { y, label } dashed reference line (e.g. a clinical limit).
 */
export default function LineChart({ series, unit = '', height = 220, target, label }) {
  const wrapRef = useRef(null)
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState(null)
  const [showTable, setShowTable] = useState(false)
  const titleId = useId()

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const xs = series[0]?.values.map((v) => v.x) ?? []
  if (xs.length === 0)
    return (
      <p ref={wrapRef} className="py-10 text-center text-base text-slate-500">
        No readings yet.
      </p>
    )

  const allY = series.flatMap((s) => s.values.map((v) => v.y)).concat(target ? [target.y] : [])
  const ticks = niceTicks(Math.min(...allY), Math.max(...allY))
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const innerW = width - PAD.left - PAD.right
  const innerH = height - PAD.top - PAD.bottom
  const t0 = new Date(xs[0]).getTime()
  const t1 = new Date(xs[xs.length - 1]).getTime()
  const xPos = (x) => PAD.left + (t1 === t0 ? innerW / 2 : ((new Date(x).getTime() - t0) / (t1 - t0)) * innerW)
  const yPos = (y) => PAD.top + innerH - ((y - yMin) / (yMax - yMin || 1)) * innerH

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * width
    let best = 0
    xs.forEach((x, i) => {
      if (Math.abs(xPos(x) - px) < Math.abs(xPos(xs[best]) - px)) best = i
    })
    setHover(best)
  }

  function onKey(e) {
    if (e.key === 'ArrowRight') setHover((h) => Math.min(xs.length - 1, (h ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? xs.length) - 1))
    else return
    e.preventDefault()
  }

  const fmtShort = (iso) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
  const labelIdx = xs.length <= (width < 420 ? 4 : 6) ? xs.map((_, i) => i) : [0, Math.floor((xs.length - 1) / 2), xs.length - 1]
  const hx = hover != null ? xPos(xs[hover]) : 0

  return (
    <div ref={wrapRef}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {series.length > 1 ? (
          <ul className="flex flex-wrap gap-4 text-sm text-slate-600" aria-label="Legend">
            {series.map((s, i) => (
              <li key={s.name} className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full" style={{ background: SERIES_COLORS[i] }} />
                {s.name}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          className="cursor-pointer text-sm font-medium text-brand-600 hover:text-brand-700"
        >
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="py-2 pr-4 font-semibold">Date</th>
                {series.map((s) => (
                  <th key={s.name} className="py-2 pr-4 font-semibold">
                    {s.name} {unit && `(${unit})`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {xs.map((x, i) => (
                <tr key={x}>
                  <td className="py-2 pr-4 text-slate-600">{formatDate(x)}</td>
                  {series.map((s) => (
                    <td key={s.name} className="py-2 pr-4 font-semibold text-slate-900 tabular-nums">
                      {s.values[i]?.y}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            width="100%"
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-labelledby={titleId}
            tabIndex={0}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            onKeyDown={onKey}
            onBlur={() => setHover(null)}
            className="block touch-none outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <title id={titleId}>{label || series.map((s) => s.name).join(' and ')} over time</title>

            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={yPos(t)} y2={yPos(t)} stroke="#eef2f6" />
                <text x={PAD.left - 8} y={yPos(t)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[11px]">
                  {t}
                </text>
              </g>
            ))}
            {labelIdx.map((i) => (
              <text
                key={xs[i]}
                x={xPos(xs[i])}
                y={height - 8}
                textAnchor={i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle'}
                className="fill-slate-400 text-[11px]"
              >
                {fmtShort(xs[i])}
              </text>
            ))}

            {target && (
              <g>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={yPos(target.y)}
                  y2={yPos(target.y)}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                />
                <text x={width - PAD.right + 6} y={yPos(target.y)} dy="0.32em" className="fill-slate-500 text-[11px]">
                  {target.label}
                </text>
              </g>
            )}

            {hover != null && (
              <line x1={hx} x2={hx} y1={PAD.top} y2={PAD.top + innerH} stroke="#94a3b8" strokeWidth="1" />
            )}

            {series.map((s, si) => {
              const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${xPos(v.x)},${yPos(v.y)}`).join(' ')
              const last = s.values[s.values.length - 1]
              return (
                <g key={s.name}>
                  <path d={d} fill="none" stroke={SERIES_COLORS[si]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                  {s.values.map((v, i) => (
                    <circle
                      key={v.x}
                      cx={xPos(v.x)}
                      cy={yPos(v.y)}
                      r={hover === i ? 5 : 3.5}
                      fill={SERIES_COLORS[si]}
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  ))}
                  {series.length > 1 && !target && (
                    <text x={xPos(last.x) + 8} y={yPos(last.y)} dy="0.32em" className="fill-slate-600 text-[11px] font-medium">
                      {s.name}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          {hover != null && (
            <div
              className="pointer-events-none absolute top-0 z-10 min-w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-soft"
              style={{
                left: `${(hx / width) * 100}%`,
                transform: hx > width * 0.6 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
              }}
            >
              <p className="text-xs text-slate-500">{formatDate(xs[hover])}</p>
              {series.map((s, si) => (
                <p key={s.name} className="mt-0.5 flex items-center gap-2 text-sm">
                  <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES_COLORS[si] }} />
                  <span className="font-bold text-slate-900 tabular-nums">
                    {s.values[hover]?.y} {unit}
                  </span>
                  {series.length > 1 && <span className="text-slate-500">{s.name}</span>}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
