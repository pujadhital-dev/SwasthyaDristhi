import Icon from '../common/Icon'

/** Segmented tabs; scrolls sideways on narrow screens. tabs: [{ id, label, icon?, count? }] */
export default function Tabs({ tabs, value, onChange, label }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} className="inline-flex gap-1 rounded-xl bg-slate-200/60 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition ${
              value === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.icon && <Icon name={t.icon} className="size-4" />}
            {t.label}
            {t.count != null && (
              <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600 tabular-nums">{t.count}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
