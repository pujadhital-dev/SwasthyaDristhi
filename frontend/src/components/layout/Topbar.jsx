import { useLocation } from 'react-router-dom'
import Icon from '../common/Icon'
import { Avatar } from '../ui'
import logo from '../../assets/logo.jpeg'

/** Current page label from the role's menu (longest matching path wins, so detail pages map to their section). */
function currentPage(config, pathname) {
  const match = config.nav
    .filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0]
  return match?.label
}

/** Sticky top bar: menu button (phones), section / page trail, signed-in user and log out. */
export default function Topbar({ config, user, onMenu, onLogout }) {
  const { pathname } = useLocation()
  const name = user?.full_name || 'User'
  const page = currentPage(config, pathname)
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open menu"
        className="-ml-1 cursor-pointer rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
      >
        <Icon name="menu" className="size-5" />
      </button>
      <img src={logo} alt="SwasthyaDrishti" className="h-7 w-auto lg:hidden" />

      <nav aria-label="Breadcrumb" className="hidden items-center gap-2 text-sm lg:flex">
        <span className="text-slate-500">{config.section}</span>
        {page && (
          <>
            <Icon name="chevronRight" className="size-3.5 text-slate-300" />
            <span className="font-medium text-slate-900">{page}</span>
          </>
        )}
      </nav>

      <div className="ml-auto flex min-w-0 items-center gap-3">
        <div className="hidden min-w-0 text-right sm:block">
          <p className="truncate text-sm leading-tight font-semibold text-slate-900">
            {config.namePrefix}
            {name}
          </p>
          <p className="truncate text-xs text-slate-500">{config.subtitle(user)}</p>
        </div>
        <Avatar name={name} size="size-9" />
        <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden="true" />
        <button
          type="button"
          onClick={onLogout}
          aria-label="Log out"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Icon name="logout" className="size-4" />
          <span className="hidden sm:inline">Log out</span>
        </button>
      </div>
    </header>
  )
}
