import { Link, NavLink } from 'react-router-dom'
import Icon from '../common/Icon'
import logo from '../../assets/logo.jpeg'

/** Left navigation: logo, the role's menu and a short role note. */
export default function Sidebar({ config, badges = {}, onNavigate }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center border-b border-slate-200 px-5">
        <Link to={config.home} onClick={onNavigate} aria-label="SwasthyaDrishti dashboard home">
          <img src={logo} alt="SwasthyaDrishti" className="h-9 w-auto" />
        </Link>
      </div>

      <p className="px-5 pt-6 pb-2 text-[0.7rem] font-semibold tracking-[0.12em] text-slate-400 uppercase">
        {config.section}
      </p>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
        {config.nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === config.home}
            onClick={onNavigate}
            className={({ isActive }) =>
              `relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${
                isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute inset-y-1.5 -left-3 w-[3px] rounded-r bg-brand-600" aria-hidden="true" />
                )}
                <Icon name={item.icon} className={`size-[1.15rem] ${isActive ? 'text-brand-600' : 'text-slate-400'}`} />
                <span className="flex-1">{item.label}</span>
                {item.badgeKey && badges[item.badgeKey] > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                    {badges[item.badgeKey]}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="m-3 rounded-md border border-brand-100 bg-brand-50/70 p-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-brand-900">
          <Icon name={config.card.icon} className="size-4 text-brand-600" />
          {config.card.title}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{config.card.text}</p>
      </div>
    </div>
  )
}
