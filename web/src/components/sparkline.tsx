import { memo } from 'react'
import type { Beat } from '@/lib/types'
import { cn } from '@/lib/utils'

type P = { x: number; y: number }

/** Monotone cubic (Fritsch-Carlson) path through the points; no overshoot. */
function smoothPath(p: P[]): string {
  const n = p.length
  const f = (v: number) => v.toFixed(1)
  if (n === 1) return `M${f(p[0].x)},${f(p[0].y)}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1].x - p[i].x)
    m.push((p[i + 1].y - p[i].y) / (dx[i] || 1))
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  t.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0
      t[i + 1] = 0
      continue
    }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const h = Math.hypot(a, b)
    if (h > 3) {
      t[i] = (3 * a * m[i]) / h
      t[i + 1] = (3 * b * m[i]) / h
    }
  }
  let d = `M${f(p[0].x)},${f(p[0].y)}`
  for (let i = 0; i < n - 1; i++) {
    const k = dx[i] / 3
    d += `C${f(p[i].x + k)},${f(p[i].y + t[i] * k)} ${f(p[i + 1].x - k)},${f(p[i + 1].y - t[i + 1] * k)} ${f(p[i + 1].x)},${f(p[i + 1].y)}`
  }
  return d
}

/** Tiny latency sparkline drawn from the beats' `l` values (gaps where there's no latency). */
export const Sparkline = memo(function Sparkline({
  beats,
  width = 88,
  height = 24,
  className,
}: {
  beats: Beat[]
  width?: number
  height?: number
  className?: string
}) {
  const pts = beats.map((b) => (b.s === 1 || b.s === 2) && b.l != null ? b.l : null)
  const vals = pts.filter((v): v is number => v !== null)
  if (vals.length < 2) return <svg width={width} height={height} className={className} aria-hidden />
  const max = Math.max(...vals)
  const min = Math.min(...vals)
  const span = max - min || 1
  const step = width / Math.max(1, pts.length - 1)
  // Split into runs separated by gaps, then draw each as a monotone cubic curve.
  const runs: { x: number; y: number }[][] = []
  let cur: { x: number; y: number }[] | null = null
  pts.forEach((v, i) => {
    if (v === null) {
      cur = null
      return
    }
    if (!cur) runs.push((cur = []))
    cur.push({ x: i * step, y: height - 2 - ((v - min) / span) * (height - 4) })
  })
  const d = runs.map(smoothPath).join('')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn('chart-glow', className)} aria-hidden>
      <path d={d} fill="none" stroke="var(--chart)" strokeWidth={1.25} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
})
