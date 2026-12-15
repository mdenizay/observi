import { useId } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  value: number | null
  label?: string
  className?: string
}

const R = 80
const CX = 100
const CY = 100
const LEN = Math.PI * R

/** Semicircle gauge: track in --empty, arc in --primary, big percentage in the middle. */
export function UptimeGauge({ value, label, className }: Props) {
  const gid = useId().replace(/:/g, '')
  const has = value !== null && value !== undefined && Number.isFinite(value)
  const pct = has ? Math.min(100, Math.max(0, value)) : 0
  const arc = `M${CX - R},${CY} A${R},${R} 0 0 1 ${CX + R},${CY}`
  return (
    <div className={cn('glass glow-b relative overflow-hidden rounded-2xl border px-4 pt-4 pb-3 shadow-card', className)}>
      <svg viewBox="0 0 200 112" className="mx-auto block w-full max-w-64" role="img" aria-label={label}>
        <defs>
          <filter id={`f${gid}`} x="-20%" y="-20%" width="140%" height="160%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <path d={arc} fill="none" stroke="var(--empty)" strokeWidth={14} strokeLinecap="round" />
        {has && pct > 0 && (
          <>
            <path
              d={arc}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={14}
              strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * LEN} ${LEN}`}
              opacity={0.45}
              filter={`url(#f${gid})`}
            />
            <path
              d={arc}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={14}
              strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * LEN} ${LEN}`}
            />
          </>
        )}
        <text
          x={CX}
          y={CY - 8}
          textAnchor="middle"
          className="display-num"
          fill="currentColor"
          style={{ fontSize: has ? 34 : 30 }}
        >
          {has ? `${pct.toFixed(pct >= 99.995 || pct === 0 ? 0 : 2)}%` : '—'}
        </text>
      </svg>
      {label && <div className="text-muted-foreground -mt-1 text-center text-xs">{label}</div>}
    </div>
  )
}
