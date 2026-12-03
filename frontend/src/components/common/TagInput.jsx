import { useState } from 'react'
import Icon from './Icon'

/**
 * Type a word and press Enter (or comma) to add it as a tag. Used for allergies and
 * chronic conditions. value: string[]; onChange(next: string[]).
 */
export default function TagInput({ id, value, onChange, placeholder, suggestions = [], max = 30 }) {
  const [text, setText] = useState('')

  function add(raw) {
    const item = raw.trim().replace(/\s+/g, ' ')
    setText('')
    if (!item || value.length >= max || value.some((v) => v.toLowerCase() === item.toLowerCase())) return
    onChange([...value, item])
  }

  const unused = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()))

  return (
    <div>
      <div className="input input-ok flex min-h-12 flex-wrap items-center gap-1.5 py-2 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-brand-50 py-0.5 pr-1 pl-2 text-sm font-medium text-brand-800">
            {v}
            <button
              type="button"
              onClick={() => onChange(value.filter((x) => x !== v))}
              aria-label={`Remove ${v}`}
              className="cursor-pointer rounded p-0.5 text-brand-500 hover:bg-brand-100 hover:text-brand-800"
            >
              <Icon name="x" className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          onChange={(e) => {
            const v = e.target.value
            if (v.endsWith(',')) add(v.slice(0, -1))
            else setText(v)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(text)
            } else if (e.key === 'Backspace' && !text && value.length) {
              onChange(value.slice(0, -1))
            }
          }}
          onBlur={() => text && add(text)}
          placeholder={value.length ? '' : placeholder}
          className="min-w-24 flex-1 border-0 bg-transparent p-0.5 text-base outline-none placeholder:text-slate-400"
        />
      </div>
      {unused.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {unused.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="cursor-pointer rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
