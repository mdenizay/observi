import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { matchPath, NavLink, Outlet, useLocation } from 'react-router'
import { BarChart3, Bell, ChevronRight, Folder, House, Loader2, Menu, Plus, Search, Settings, Users, Wrench, type LucideIcon } from 'lucide-react'
import { ActivityBell } from '@/components/activity-bell'
import { CommandPalette } from '@/components/command-palette'
import { Logo } from '@/components/logo'
import { UpdateNotice } from '@/components/update-notice'
import { UserMenu } from '@/components/user-menu'
import { Button } from '@/components/ui/button'
import { isMac, Kbd } from '@/components/ui/kbd'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useIsAdmin } from '@/hooks/use-auth'
import { useLiveStatus, useLiveUpdates } from '@/hooks/use-live-updates'
import { useGlobalShortcuts } from '@/hooks/use-shortcuts'
import { checkServerVersion } from '@/hooks/use-update'
import { useI18n, type Key } from '@/i18n'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  labelKey: Key
  icon: LucideIcon
  end?: boolean
}

const monitoring: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: House },
  { to: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
  { to: '/monitors/new', labelKey: 'nav.newMonitor', icon: Plus, end: true },
]
const settingsItem: NavItem = { to: '/settings', labelKey: 'nav.settings', icon: Settings }
// Superadmins: Settings closes the Administration group; regular users: it sits under Monitoring.
const admin: NavItem[] = [
  { to: '/groups', labelKey: 'nav.groups', icon: Folder },
  { to: '/maintenance', labelKey: 'nav.maintenance', icon: Wrench },
  { to: '/users', labelKey: 'nav.users', icon: Users },
  { to: '/notifications', labelKey: 'nav.notifications', icon: Bell },
  settingsItem,
]

function NavItemLink({ item, onNavigate, rail = false }: { item: NavItem; onNavigate?: () => void; rail?: boolean }) {
  const { t } = useI18n()
  const label = t(item.labelKey)
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={rail ? label : undefined}
      aria-label={rail ? label : undefined}
      className={({ isActive }) =>
        cn(
          'text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring/50 flex items-center transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] outline-none focus-visible:ring-[3px]',
          rail ? 'mx-auto size-11 justify-center rounded-2xl' : 'h-9 gap-2.5 rounded-xl px-3 text-[13px] font-medium',
          isActive &&
            'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground ' +
              (rail ? 'shadow-[0_8px_24px_-8px_var(--primary)]' : 'shadow-[0_10px_28px_-14px_var(--primary)]'),
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon className={cn(rail ? 'size-5' : 'size-4', isActive ? 'text-primary-foreground' : 'text-muted-foreground')} strokeWidth={1.75} />
          {rail ? <span className="sr-only">{label}</span> : label}
        </>
      )}
    </NavLink>
  )
}

function SidebarContent({ onNavigate, rail = false }: { onNavigate?: () => void; rail?: boolean }) {
  const { t } = useI18n()
  const isAdmin = useIsAdmin()
  const section = (label: string, items: NavItem[], first = false) => (
    <div className="flex flex-col gap-1">
      {rail ? (
        !first && <div role="separator" className="bg-border mx-auto my-2 h-px w-8" />
      ) : (
        <div className="text-muted-foreground/70 px-3 pt-4 pb-1.5 text-[10px] font-semibold tracking-[0.18em] uppercase">{label}</div>
      )}
      {items.map((it) => (
        <NavItemLink key={it.to} item={it} onNavigate={onNavigate} rail={rail} />
      ))}
    </div>
  )
  if (rail) {
    const main = isAdmin ? admin.filter((i) => i !== settingsItem) : []
    return (
      <div className="flex h-full flex-col items-stretch py-3">
        <div className="flex h-12 shrink-0 items-center justify-center">
          <Logo compact onNavigate={onNavigate} />
        </div>
        <nav className="scrollbar-thin flex flex-1 flex-col overflow-y-auto px-3 pb-2">
          {section(t('nav.section.monitoring'), isAdmin ? monitoring : [monitoring[0]], true)}
          {isAdmin && section(t('nav.section.admin'), main)}
        </nav>
        <div className="flex flex-col items-stretch gap-1 px-3">
          {isAdmin && <UpdateNotice compact />}
          <NavItemLink item={settingsItem} rail />
          <div className="bg-border mx-auto my-1.5 h-px w-8" />
          <div className="flex justify-center pb-1">
            <UserMenu compact side="right" />
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Logo onNavigate={onNavigate} />
      </div>
      <nav className="scrollbar-thin flex flex-1 flex-col overflow-y-auto px-3 pb-2">
        {section(t('nav.section.monitoring'), isAdmin ? monitoring : [monitoring[0], settingsItem])}
        {isAdmin && section(t('nav.section.admin'), admin)}
      </nav>
      {isAdmin && <UpdateNotice onNavigate={onNavigate} />}
      <div className="border-t border-border/60 p-2.5">
        <UserMenu onNavigate={onNavigate} />
      </div>
    </div>
  )
}

function useBreadcrumb(): string[] {
  const { t } = useI18n()
  const { pathname } = useLocation()
  if (matchPath('/dashboard/*', pathname)) return [t('nav.section.monitoring'), t('nav.dashboard')]
  if (matchPath('/monitors/new', pathname)) return [t('nav.section.monitoring'), t('nav.newMonitor')]
  if (matchPath('/monitors/:id/edit', pathname)) return [t('nav.section.monitoring'), t('mf.titleEdit')]
  if (matchPath('/groups', pathname)) return [t('nav.section.admin'), t('nav.groups')]
  if (matchPath('/reports', pathname)) return [t('nav.section.monitoring'), t('nav.reports')]
  if (matchPath('/maintenance', pathname)) return [t('nav.section.admin'), t('nav.maintenance')]
  if (matchPath('/users', pathname)) return [t('nav.section.admin'), t('nav.users')]
  if (matchPath('/notifications', pathname)) return [t('nav.section.admin'), t('nav.notifications')]
  if (matchPath('/settings', pathname)) return [t('nav.settings')]
  return []
}

/** Shows nothing while live updates are healthy; a small amber notice while reconnecting. */
function LiveIndicator({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  const status = useLiveStatus()
  if (status !== 'reconnecting') return null
  return (
    <div
      role="status"
      title={t('live.offHint')}
      className={cn(
        'text-pending border-pending/30 bg-pending/8 flex h-7 items-center gap-2 rounded-full border px-2.5 text-xs font-medium',
        compact && 'px-2',
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      <span className={cn(compact && 'sr-only')}>{t('live.reconnecting')}</span>
    </div>
  )
}

/** Checks the server version on start and after every reconnect. */
function useServerVersionWatch() {
  const status = useLiveStatus()
  const prev = useRef(status)
  useEffect(() => {
    void checkServerVersion()
  }, [])
  useEffect(() => {
    if (prev.current === 'reconnecting' && status === 'live') void checkServerVersion()
    prev.current = status
  }, [status])
}

export function AppShell() {
  const { t } = useI18n()
  const isAdmin = useIsAdmin()
  const [open, setOpen] = useState(false)
  const [palette, setPalette] = useState(false)
  const crumbs = useBreadcrumb()
  const togglePalette = useCallback(() => setPalette((p) => !p), [])
  useLiveUpdates(true)
  useServerVersionWatch()
  useGlobalShortcuts({ togglePalette, isAdmin })

  return (
    <div className="min-h-dvh lg:pl-[6rem]">
      <aside className="glass glow-bl shadow-raised fixed inset-y-3 left-3 z-30 hidden w-[4.5rem] overflow-hidden rounded-[1.75rem] border border-border lg:block">
        <SidebarContent rail />
      </aside>

      <header className="bg-background/65 sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border/50 px-3 backdrop-blur-xl sm:px-4 lg:px-8">
        <Button
          variant="outline"
          size="icon-sm"
          className="rounded-xl lg:hidden"
          onClick={() => setOpen(true)}
          aria-label={t('nav.openMenu')}
        >
          <Menu />
        </Button>
        <div className="min-w-0 lg:hidden">
          <Logo />
        </div>
        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex">
          {crumbs.map((c, i) => (
            <Fragment key={i}>
              {i > 0 && <ChevronRight className="text-muted-foreground/60 size-3.5 shrink-0" />}
              <span
                className={cn('truncate', i === crumbs.length - 1 ? 'text-foreground font-medium' : 'text-muted-foreground')}
                aria-current={i === crumbs.length - 1 ? 'page' : undefined}
              >
                {c}
              </span>
            </Fragment>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setPalette(true)}
          className="bg-card/70 text-muted-foreground hover:border-border-strong hover:bg-card focus-visible:ring-ring/50 ml-1 hidden h-10 min-w-0 flex-1 items-center gap-2 rounded-full border border-border pr-1.5 pl-4 text-sm shadow-xs transition-colors outline-none focus-visible:ring-[3px] sm:flex sm:max-w-[28rem]"
        >
          <Search className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">{t('hdr.searchPlaceholder')}</span>
          <Kbd>{isMac ? '⌘' : 'Ctrl'} K</Kbd>
        </button>
        <div className="flex-1" />
        <div className="hidden sm:block">
          <LiveIndicator />
        </div>
        <div className="sm:hidden">
          <LiveIndicator compact />
        </div>
        <Button
          variant="outline"
          size="icon-sm"
          className="rounded-xl sm:hidden"
          onClick={() => setPalette(true)}
          aria-label={t('search.button')}
        >
          <Search />
        </Button>
        <ActivityBell />
        <div className="lg:hidden">
          <UserMenu compact />
        </div>
      </header>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="bg-sidebar p-0">
          <SheetTitle className="sr-only">{t('nav.menu')}</SheetTitle>
          <SheetDescription className="sr-only">{t('nav.menuDesc')}</SheetDescription>
          <SidebarContent onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <CommandPalette open={palette} onOpenChange={setPalette} />

      <main className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <Suspense
          fallback={
            <div className="flex justify-center py-24">
              <Loader2 className="text-muted-foreground size-5 animate-spin" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

export function PageHeader({
  title,
  description,
  count,
  actions,
}: {
  title: string
  description?: React.ReactNode
  count?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 lg:mb-8">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[1.75rem]">{title}</h1>
          {count !== undefined && (
            <span className="text-muted-foreground num rounded-full border border-border bg-card/60 px-2.5 py-0.5 text-xs">
              {count}
            </span>
          )}
        </div>
        {description && <p className="text-muted-foreground/90 mt-1.5 max-w-prose text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
