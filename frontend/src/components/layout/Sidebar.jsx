import { Link, NavLink } from 'react-router-dom'
import Icon from '../common/Icon'
import logo from '../../assets/logo.jpeg'

/** Left navigation: logo, the role's menu and an info card. */
export default function Sidebar({ config, badges = {}, onNavigate }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[4.5rem] items-center px-6">
        <Link to={config.home} onClick={onNavigate} aria-label="SwasthyaDrishti dashboard home">
          <img src={logo} alt="SwasthyaDrishti" className="h-10 w-auto" />
        </Link>
      </div>

      <p className="px-6 pt-4 pb-2 text-xs font-bold tracking-[0.14em] text-slate-400 uppercase">{config.section}</p>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
        {config.nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === config.home}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3.5 py-3 text-base font-semibold transition ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon name={item.icon} className={`size-[1.35rem] ${isActive ? 'text-brand-600' : 'text-slate-400'}`} />
                <span className="flex-1">{item.label}</span>
                {item.badgeKey && badges[item.badgeKey] > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 tabular-nums">
                    {badges[item.badgeKey]}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="m-3 rounded-xl bg-brand-950 p-4 text-white">
        <div className="flex items-center gap-2 text-base font-semibold">
          <Icon name={config.card.icon} className="size-4 text-health-400" />
          {config.card.title}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">{config.card.text}</p>
      </div>
    </div>
  )
}
