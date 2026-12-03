import { NavLink } from 'react-router-dom'
import Icon from '../common/Icon'

/** Bottom tab bar on phones and tablets, for the most used pages. */
export default function MobileNav({ config, badges = {} }) {
  const items = config.nav.filter((i) => i.mobile).slice(0, 5)
  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => (
          <li key={item.to} className="flex-1">
            <NavLink
              to={item.to}
              end={item.to === config.home}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 py-2.5 text-[0.7rem] font-semibold ${
                  isActive ? 'text-brand-600' : 'text-slate-500'
                }`
              }
            >
              <Icon name={item.icon} className="size-[1.35rem]" />
              <span className="max-w-full truncate px-1">{item.label}</span>
              {item.badgeKey && badges[item.badgeKey] > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-2 grid size-4 place-items-center rounded-full bg-amber-500 text-[0.6rem] text-white">
                  {badges[item.badgeKey]}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
