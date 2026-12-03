import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { AccountLayout } from '../layouts/AccountLayout'
import { AppLayout } from '../layouts/AppLayout'
import { LoginPage } from '../features/auth/LoginPage'
import { RegisterPage } from '../features/auth/RegisterPage'
import { MfaPage } from '../features/auth/MfaPage'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { TrackingPage } from '../features/tracking/TrackingPage'
import { GeofencesPage } from '../features/geofences/GeofencesPage'
import { DevicesPage } from '../features/devices/DevicesPage'
import { AlertsPage } from '../features/alerts/AlertsPage'
import { NotFoundPage } from '../features/not-found/NotFoundPage'
import { pageTitles } from './navigation'
import { SessionProvider } from './SessionProvider'
import { SessionGuard } from './SessionGuard'

function RouteAccessibility() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = `${pageTitles[pathname] ?? 'Page not found'} | CLMS`
    document.getElementById('main-content')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <SessionProvider>
      <RouteAccessibility />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route element={<AccountLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/mfa" element={<MfaPage />} />
        </Route>
        <Route element={<SessionGuard />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/tracking" element={<TrackingPage />} />
          <Route path="/geofences" element={<GeofencesPage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
      </Routes>
      </SessionProvider>
    </BrowserRouter>
  )
}
