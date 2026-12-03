import Icon from '../common/Icon'
import { Avatar } from '../ui'
import logo from '../../assets/logo.jpeg'

/** Sticky top bar: menu button (phones), signed-in user and log out. */
export default function Topbar({ config, user, onMenu, onLogout }) {
  const name = user?.full_name || 'User'
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:h-[4.5rem] sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open menu"
        className="-ml-1 cursor-pointer rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
      >
        <Icon name="menu" className="size-5" />
      </button>
      <img src={logo} alt="SwasthyaDrishti" className="h-7 w-auto lg:hidden" />

      <div className="ml-auto flex min-w-0 items-center gap-3">
        <div className="hidden min-w-0 text-right sm:block">
          <p className="truncate text-base leading-tight font-semibold text-slate-900">
            {config.namePrefix}
            {name}
          </p>
          <p className="truncate text-sm text-slate-500">{config.subtitle(user)}</p>
        </div>
        <Avatar name={name} />
        <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden="true" />
        <button
          type="button"
          onClick={onLogout}
          aria-label="Log out"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-base font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Icon name="logout" className="size-4" />
          <span className="hidden sm:inline">Log out</span>
        </button>
      </div>
    </header>
  )
}
