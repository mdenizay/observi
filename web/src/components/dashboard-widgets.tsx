import { useMemo } from 'react'
import { Globe, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { statusDot } from '@/components/status-badge'
import { useActivity } from '@/hooks/use-activity'
import { useNow } from '@/hooks/use-now'
import { useI18n } from '@/i18n'
import { describeActivity, kindStyle } from '@/lib/activity-view'
import { formatDate, formatLatency, formatRelative } from '@/lib/format'
import type { MonitorSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

function WidgetCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="glass glow-br gap-0 overflow-hidden rounded-2xl py-0">
      <h2 className="px-4 pt-4 pb-2 text-sm font-semibold sm:px-5">{title}</h2>
      {children}
    </Card>
  )
}

const rowCls =
  'pill-row focus-visible:ring-ring/50 w-full text-left outline-none focus-visible:ring-[3px] rounded-2xl [&:hover>.pill-seg]:border-border-strong'
const tileCls = 'pill-seg flex size-10 shrink-0 items-center justify-center'
const bodyCls = 'pill-seg flex min-w-0 flex-1 flex-col justify-center px-3 py-1.5'
const valCls = 'pill-seg num flex shrink-0 items-center rounded-full px-3 text-xs whitespace-nowrap'

function Empty({ text }: { text: string }) {
  return <p className="text-muted-foreground px-5 pt-1 pb-6 text-center text-sm">{text}</p>
}

/* ---------------------------------------------------------- expiring soon */

interface ExpiryItem {
  key: string
  monitorId: number
  name: string
  kind: 'ssl' | 'domain'
  expires: number
  days: number
  status: 'ok' | 'expiring' | 'expired' | 'unknown'
}

export function ExpiringSoon({ monitors, onOpen }: { monitors: MonitorSummary[] | undefined; onOpen: (id: number) => void }) {
  const { t } = useI18n()
  const items = useMemo(() => {
    const out: ExpiryItem[] = []
    for (const m of monitors ?? []) {
      if (m.cert) out.push({ key: `s${m.id}`, monitorId: m.id, name: m.name, kind: 'ssl', expires: m.cert.expires_at, days: m.cert.days_left, status: m.cert.status })
      if (m.domain && m.domain.expires_at !== null && m.domain.days_left !== null)
        out.push({ key: `d${m.id}`, monitorId: m.id, name: m.domain.name, kind: 'domain', expires: m.domain.expires_at, days: m.domain.days_left, status: m.domain.status })
    }
    return out.sort((a, b) => a.expires - b.expires).slice(0, 8)
  }, [monitors])

  return (
    <WidgetCard title={t('widget.expiring')}>
      {!monitors ? (
        <div className="grid gap-2 px-5 pb-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Empty text={t('widget.expiringEmpty')} />
      ) : (
        <ul className="grid gap-1.5 px-3 pb-3 sm:px-4">
          {items.map((x) => {
            const Icon = x.kind === 'ssl' ? Lock : Globe
            return (
              <li key={x.key}>
                <button type="button" onClick={() => onOpen(x.monitorId)} className={rowCls}>
                  <span className={tileCls}>
                    <Icon className="text-muted-foreground size-4" />
                  </span>
                  <span className={bodyCls}>
                    <span className="block truncate text-sm font-medium">{x.name}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {t(x.kind === 'ssl' ? 'widget.kindSsl' : 'widget.kindDomain')} · {formatDate(x.expires)}
                    </span>
                  </span>
                  <Badge variant={x.status === 'expired' || x.days < 0 ? 'down' : x.status === 'expiring' ? 'pending' : 'muted'} className="num my-auto shrink-0 rounded-full px-3 py-1">
                    {x.days < 0 ? t('widget.expired') : t('widget.daysLeft', { n: x.days })}
                  </Badge>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </WidgetCard>
  )
}

/* -------------------------------------------------------- recent incidents */

export function RecentIncidents({ onOpen }: { onOpen: (id: number) => void }) {
  const { t, lang } = useI18n()
  const now = useNow(30_000)
  const { items, isPending, isError } = useActivity()
  const list = items.slice(0, 8)
  return (
    <WidgetCard title={t('widget.incidents')}>
      {isPending ? (
        <div className="grid gap-2 px-5 pb-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : isError ? (
        <Empty text={t('widget.loadFailed')} />
      ) : list.length === 0 ? (
        <Empty text={t('widget.incidentsEmpty')} />
      ) : (
        <ul className="grid gap-1.5 px-3 pb-3 sm:px-4">
          {list.map((a) => {
            const st = kindStyle[a.kind]
            const { title, sub } = describeActivity(a, t, lang)
            return (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a.monitor_id)} className={rowCls}>
                  <span className={tileCls}>
                    <span className={cn('flex size-7 items-center justify-center rounded-full', st.cls)}>
                      <st.icon className="size-4" />
                    </span>
                  </span>
                  <span className={bodyCls}>
                    <span className="block text-sm leading-snug font-medium [overflow-wrap:anywhere]">{title}</span>
                    {sub && <span className="text-muted-foreground mt-0.5 block text-xs [overflow-wrap:anywhere]">{sub}</span>}
                  </span>
                  <span className={cn(valCls, 'text-muted-foreground my-auto h-7')}>{formatRelative(a.t, now)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </WidgetCard>
  )
}

/* -------------------------------------------------------- slowest monitors */

export function SlowestMonitors({ monitors, onOpen }: { monitors: MonitorSummary[] | undefined; onOpen: (id: number) => void }) {
  const { t } = useI18n()
  const top = useMemo(
    () =>
      (monitors ?? [])
        .filter((m) => m.active && m.latency_ms !== null)
        .sort((a, b) => (b.latency_ms ?? 0) - (a.latency_ms ?? 0))
        .slice(0, 5),
    [monitors],
  )
  const max = Math.max(1, ...top.map((m) => m.latency_ms ?? 0))
  return (
    <WidgetCard title={t('widget.slowest')}>
      {!monitors ? (
        <div className="grid gap-2 px-5 pb-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : top.length === 0 ? (
        <Empty text={t('widget.slowestEmpty')} />
      ) : (
        <ul className="grid gap-1.5 px-3 pb-3 sm:px-4">
          {top.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => onOpen(m.id)} className={rowCls}>
                <span className={tileCls}>
                  <span className={cn('size-2.5 rounded-full', statusDot[m.status])} />
                </span>
                <span className={bodyCls}>
                  <span className="block truncate text-sm font-medium">{m.name}</span>
                  <span className="bg-muted mt-1 block h-1 overflow-hidden rounded-full" aria-hidden>
                    <span className="bg-primary/70 block h-full rounded-full" style={{ width: `${Math.max(3, ((m.latency_ms ?? 0) / max) * 100)}%` }} />
                  </span>
                </span>
                <span className={cn(valCls, 'text-foreground my-auto h-7')}>{formatLatency(m.latency_ms)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  )
}
