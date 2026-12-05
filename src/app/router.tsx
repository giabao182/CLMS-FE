import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { AccountLayout } from '../layouts/AccountLayout'
import { AppLayout } from '../layouts/AppLayout'
import { LoginPage } from '../features/auth/LoginPage'
import { RegisterPage } from '../features/auth/RegisterPage'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { AddChildPage } from '../features/children/AddChildPage'
import { ChildProfilePage } from '../features/children/ChildProfilePage'
import { NotFoundPage } from '../features/not-found/NotFoundPage'
import { SecurityPage } from '../features/security/SecurityPage'
import { addChildPath, childProfileRoute, pageTitle, securityPath } from './navigation'
import { SessionProvider } from './SessionProvider'
import { SessionGuard } from './SessionGuard'

function RouteAccessibility() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = `${pageTitle(pathname)} | CLMS`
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
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route element={<SessionGuard />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path={addChildPath} element={<AddChildPage />} />
              <Route path={childProfileRoute} element={<ChildProfilePage />} />
              <Route path={securityPath} element={<SecurityPage />} />
            </Route>
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  )
}
