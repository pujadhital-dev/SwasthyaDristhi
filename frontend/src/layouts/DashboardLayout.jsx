import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import Icon from '../components/common/Icon'
import MobileNav from '../components/layout/MobileNav'
import Sidebar from '../components/layout/Sidebar'
import Topbar from '../components/layout/Topbar'
import { NAVIGATION } from '../config/navigation'
import { ToastProvider } from '../context/ToastContext'
import { prescriptions } from '../data/mockData'
import { getCurrentUser, logout } from '../services/authService'

/**
 * App shell shared by the admin, doctor and patient dashboards:
 * fixed sidebar on desktop, slide-in drawer + bottom tab bar on phones.
 */
export default function DashboardLayout({ role }) {
  const config = NAVIGATION[role]
  const navigate = useNavigate()
  const user = getCurrentUser()
  const [menuOpen, setMenuOpen] = useState(false)
  // Counters shown next to menu items (sample data until the API exists).
  const badges = role === 'doctor' ? { drafts: prescriptions.filter((r) => r.status === 'draft').length } : {}

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-slate-50">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-slate-200 bg-white lg:block">
          <Sidebar config={config} badges={badges} />
        </aside>

        {menuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-slate-950/40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-lift">
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="absolute top-4 right-3 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <Icon name="close" className="size-5" />
              </button>
              <Sidebar config={config} badges={badges} onNavigate={() => setMenuOpen(false)} />
            </aside>
          </div>
        )}

        <div className="lg:pl-72">
          <Topbar config={config} user={user} onMenu={() => setMenuOpen(true)} onLogout={handleLogout} />
          <main className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6 sm:pt-8 lg:px-8 lg:pb-10">
            <Outlet />
          </main>
        </div>

        <MobileNav config={config} badges={badges} />
      </div>
    </ToastProvider>
  )
}
