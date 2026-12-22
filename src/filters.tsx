// Search box with a "Filter" button: the choices open in a panel (a sheet on phones), and every
// active choice is listed under the search as a chip that removes it. Used by every list page.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Filter, Search, X } from 'lucide-react'

export interface ActiveFilter { key: string; label: string; clear: () => void }

export function SearchBox({ query, setQuery, label }: { query: string; setQuery: (s: string) => void; label: string }) {
  return (
    <label className="search">
      <Search size={18} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher · ابحث · Search" autoComplete="off" spellCheck={false} />
      {query && <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
    </label>
  )
}

/** The search box, the Filter button and its panel, and the chips of the active choices. */
export function SearchAndFilters({ query, setQuery, label, active, children }: {
  query: string; setQuery: (s: string) => void; label: string; active: ActiveFilter[]; children: ReactNode
}) {
  return (
    <>
      <div className="search-row">
        <SearchBox query={query} setQuery={setQuery} label={label} />
        <FilterMenu active={active.length}>{children}</FilterMenu>
      </div>
      <ActiveFilters items={active} />
    </>
  )
}

/** A "Filter" button (or another name and icon) that opens the choices in a panel; closes on Escape, "Done" or a click outside. */
export function FilterMenu({ active, children, label = 'Filter', icon, panelLabel = 'Filters' }: {
  active: number; children: ReactNode; label?: string; icon?: ReactNode; panelLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="filter-menu" ref={box}>
      <button ref={button} className={`btn ${active ? '' : 'ghost'}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {icon ?? <Filter size={18} aria-hidden="true" />} {label}{active > 0 && <span className="filter-count" aria-label={`${active} active`}>{active}</span>}
      </button>
      {open && (
        <div className="filter-panel" id={id} role="group" aria-label={panelLabel}>
          {children}
          <div className="filter-done"><button className="btn small" onClick={() => setOpen(false)}>Done</button></div>
        </div>
      )}
    </div>
  )
}

/** One group of choices, with an English legend and its Arabic name. */
export function FilterGroup({ legend, ar, children, note }: { legend: string; ar: string; children: ReactNode; note?: ReactNode }) {
  return (
    <fieldset>
      <legend>{legend} <span lang="ar" dir="rtl">{ar}</span></legend>
      {children}
      {note && <p className="choice-note small">{note}</p>}
    </fieldset>
  )
}

/** A radio button or a tick box with its label and an optional count on the right. */
export function Choice({ type = 'radio', name, checked, onChange, count, lang, sub, children }: {
  type?: 'radio' | 'checkbox'; name?: string; checked: boolean; onChange: () => void; count?: number; lang?: string
  /** Indented under the choice above it. */
  sub?: boolean
  children: ReactNode
}) {
  return (
    <label className={`choice ${sub ? 'is-sub' : ''}`} lang={lang}>
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span className="choice-label">{children}</span>
      {count !== undefined && <span className="choice-n">{count}</span>}
    </label>
  )
}

export function ActiveFilters({ items }: { items: ActiveFilter[] }) {
  if (!items.length) return null
  return (
    <ul className="active-filters" aria-label="Active filters">
      {items.map((f) => (
        <li key={f.key}><button className="chip small" onClick={f.clear} aria-label={`Remove filter: ${f.label}`}>{f.label} <X size={14} aria-hidden="true" /></button></li>
      ))}
      {items.length > 1 && <li><button className="link-btn" onClick={() => items.forEach((f) => f.clear())}>Clear all</button></li>}
    </ul>
  )
}
