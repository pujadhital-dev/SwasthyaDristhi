import Icon from '../common/Icon'

/** Underlined tabs; scrolls sideways on narrow screens. tabs: [{ id, label, icon?, count? }] */
export default function Tabs({ tabs, value, onChange, label }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} className="flex min-w-full gap-6 border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={`-mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-0.5 py-2.5 text-sm font-medium whitespace-nowrap transition ${
              value === t.id
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            }`}
          >
            {t.icon && <Icon name={t.icon} className="size-4" />}
            {t.label}
            {t.count != null && (
              <span
                className={`rounded px-1.5 text-xs tabular-nums ${value === t.id ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'}`}
              >
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
