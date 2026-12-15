import { Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { ErrorBoundary } from '@/components/error-boundary'
import { FullPageSpinner, RequireAuth, RequireSuperadmin } from '@/components/guards'
import { useBrandHead } from '@/hooks/use-brand'
import { useTheme } from '@/hooks/use-theme'
import { setUnauthorizedHandler } from '@/lib/api'
import { lazyWithReload } from '@/lib/lazy'
import { LoginPage } from '@/pages/login'
import { ResetPage } from '@/pages/reset'
import { NotFoundPage } from '@/pages/not-found'

// Route-level code splitting keeps login light.
const AppShell = lazyWithReload(() => import('@/components/app-shell').then((m) => ({ default: m.AppShell })))
const DashboardPage = lazyWithReload(() => import('@/pages/dashboard').then((m) => ({ default: m.DashboardPage })))
const MonitorFormPage = lazyWithReload(() => import('@/pages/monitor-form').then((m) => ({ default: m.MonitorFormPage })))
const NotificationsPage = lazyWithReload(() => import('@/pages/notifications').then((m) => ({ default: m.NotificationsPage })))
const SettingsPage = lazyWithReload(() => import('@/pages/settings').then((m) => ({ default: m.SettingsPage })))
const GroupsPage = lazyWithReload(() => import('@/pages/groups').then((m) => ({ default: m.GroupsPage })))
const MaintenancePage = lazyWithReload(() => import('@/pages/maintenance').then((m) => ({ default: m.MaintenancePage })))
const ReportsPage = lazyWithReload(() => import('@/pages/reports').then((m) => ({ default: m.ReportsPage })))
const SetupPage = lazyWithReload(() => import('@/pages/setup').then((m) => ({ default: m.SetupPage })))
const UsersPage = lazyWithReload(() => import('@/pages/users').then((m) => ({ default: m.UsersPage })))

/** Sends the user to /login on any 401 (except on /login). */
function UnauthorizedBridge() {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const path = location.pathname
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (path === '/login') return
      qc.setQueryData(['me'], null)
      navigate('/login', { replace: true, state: { from: path } })
    })
    return () => setUnauthorizedHandler(null)
  }, [navigate, path, qc])
  return null
}

/** Remounts the edit form when navigating between two monitors. */
function EditMonitorRoute() {
  const { id } = useParams()
  return <MonitorFormPage key={id ?? 'edit'} />
}

export function App() {
  const { resolved } = useTheme()
  useBrandHead()
  const location = useLocation()
  return (
    <>
      <UnauthorizedBridge />
      <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reset" element={<ResetPage />} />
        <Route path="/setup" element={<SetupPage />} />
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/dashboard/:id" element={<DashboardPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route element={<RequireSuperadmin />}>
              <Route path="/monitors/new" element={<MonitorFormPage key="new" />} />
              <Route path="/monitors/:id/edit" element={<EditMonitorRoute />} />
              <Route path="/groups" element={<GroupsPage />} />
              <Route path="/maintenance" element={<MaintenancePage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
      </Suspense>
      </ErrorBoundary>
      <Toaster
        theme={resolved}
        position="bottom-right"
        closeButton
        style={
          {
            '--normal-bg': 'var(--popover)',
            '--normal-text': 'var(--popover-foreground)',
            '--normal-border': 'var(--border)',
            '--border-radius': '12px',
          } as React.CSSProperties
        }
        toastOptions={{
          classNames: {
            toast: 'font-sans shadow-pop! text-[13px]!',
            success: '[&_[data-icon]]:text-up',
            error: '[&_[data-icon]]:text-down',
            warning: '[&_[data-icon]]:text-pending',
            description: 'text-muted-foreground!',
          },
        }}
      />
    </>
  )
}
