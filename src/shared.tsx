// Components used by more than one section.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink, Languages, Lightbulb, Pause, Play, RotateCcw, Star, Timer as TimerIcon } from 'lucide-react'
import type { CefrLevel, EoSource, EvidenceSource, Priority } from './types'
import { copyText, type usePrefs } from './lib'

export type PrefsApi = ReturnType<typeof usePrefs>

export const priorityRank = (p?: Priority) => (p?.type === 'reported' ? 0 : p ? 1 : 2)

/** Shows the author once someone replaces the TODO in the data file. */
export const sourceCredit = (s: EoSource) => (s.author.startsWith('TODO') ? 'source PDF provided by the user' : s.author)

/* ----------------------------------------------------------- CEFR level */

export function LevelBadge({ level }: { level: CefrLevel }) {
  return (
    <span className={`level level-${level[0].toLowerCase()}`} title={`CEFR level ${level}, estimated by this site`}>
      <span className="sr-only">Level </span>{level}
    </span>
  )
}

export function LevelNote() {
  return (
    <p className="level-note small">
      <span className="level level-a">A1</span> to <span className="level level-c">C2</span>{' '}
      CEFR level needed to ask and understand each question, estimated by this site.{' '}
      <span lang="ar" dir="rtl">مستوى كل سؤال حسب الإطار الأوروبي، تقدير من الموقع.</span>
    </p>
  )
}

/* ------------------------------------------------------------------ copy */

export function CopyButton({ text, label, children }: { text: string; label: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const onCopy = async () => {
    const ok = await copyText(text)
    setCopied(ok)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1600)
  }
  return (
    <>
      <button
        className={children ? 'btn ghost' : 'icon-btn copy'}
        onClick={onCopy}
        aria-label={children ? undefined : copied ? 'Copied' : label}
        title={children ? label : 'Copy French text'}
      >
        {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        {children && <span>{copied ? 'Copied' : children}</span>}
      </button>
      <span className="sr-only" aria-live="polite">{copied ? 'Copied to clipboard' : ''}</span>
    </>
  )
}

/* -------------------------------------------------------------- priority */

export function PriorityBadge({ type }: { type: 'reported' | 'recommended' }) {
  return type === 'reported' ? (
    <span className="badge badge-reported"><Star size={14} aria-hidden="true" fill="currentColor" /> Frequently reported in practice materials</span>
  ) : (
    <span className="badge badge-recommended"><Lightbulb size={14} aria-hidden="true" /> Recommended practice</span>
  )
}

export function PriorityPanel({ priority: p, sources, checkedOn, noun }: {
  priority: Priority
  sources: Map<string, EvidenceSource>
  checkedOn: string
  noun: 'topic' | 'subject'
}) {
  return (
    <details className={`priority priority-${p.type}`}>
      <summary>
        <PriorityBadge type={p.type} />
        <span className="why">Why?</span>
      </summary>
      <div className="priority-body">
        {p.type === 'reported' ? (
          <>
            <p>
              This {noun} appears in dated subject collections from at least two different websites. These are
              unofficial, candidate-reported or practice lists: they do <strong>not</strong> show how often the
              subject appears in the official exam.
            </p>
            <p><strong>What the evidence covers:</strong> {p.coverage}</p>
          </>
        ) : (
          <>
            <p><strong>Selection reason:</strong> {p.reason.en}</p>
            <p lang="fr" className="muted">{p.reason.fr}</p>
            <p lang="ar" dir="rtl" className="muted ar">{p.reason.ar}</p>
            <p className="small">Not enough independent, dated reports to call this {noun} frequently reported.</p>
          </>
        )}
        {p.evidence.length > 0 && (
          <ul className="evidence">
            {p.evidence.map((e, i) => {
              const s = sources.get(e.source)!
              return (
                <li key={i}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label} <ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>
                  <span className="ev-meta">{s.dateKind}: {s.date} · listed as <q lang="fr">{e.reportedAs}</q></span>
                  {noun === 'subject' && <span className="ev-meta">{s.covers}</span>}
                </li>
              )
            })}
          </ul>
        )}
        <p className="small muted">Checked on {checkedOn}. <a href="#/about">Method and all sources</a></p>
      </div>
    </details>
  )
}

/* -------------------------------------------------------------- language */

export function LangToggles({ ar, en, onChange, label }: {
  ar: boolean
  en: boolean
  onChange: (next: { ar: boolean; en: boolean }) => void
  label: string
}) {
  return (
    <div className="controls" role="group" aria-label={label}>
      <Languages size={18} aria-hidden="true" />
      <button className="btn ghost" lang="ar" dir="rtl" aria-pressed={ar} onClick={() => onChange({ ar: !ar, en })}>العربية</button>
      <button className="btn ghost" lang="en" aria-pressed={en} onClick={() => onChange({ ar, en: !en })}>English</button>
    </div>
  )
}

/** Arabic and English lines under a French text. */
export function Translations({ ar, en, arNote, showAr, showEn }: { ar: string; en?: string; arNote?: string; showAr: boolean; showEn: boolean }) {
  if (!showAr && !(showEn && en)) return null
  return (
    <div className="expl">
      {showAr && <p lang="ar" dir="rtl" className="ar">{ar}</p>}
      {showAr && arNote && <p lang="ar" dir="rtl" className="ar note small muted">متى تُستخدم: {arNote}</p>}
      {showEn && en && <p lang="en" dir="ltr" className="en">{en}</p>}
    </div>
  )
}

/* ----------------------------------------------------------------- timer */

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const DURATIONS = Array.from({ length: 17 }, (_, i) => 60 + i * 30) // 1:00 to 9:00

export function CountdownTimer({ seconds, onSeconds, note }: { seconds: number; onSeconds: (s: number) => void; note: string }) {
  const [left, setLeft] = useState(seconds)
  const [endAt, setEndAt] = useState<number | null>(null)
  const running = endAt !== null

  useEffect(() => {
    if (endAt === null) return
    const tick = () => {
      const rest = Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
      setLeft(rest)
      if (rest === 0) setEndAt(null)
    }
    const t = window.setInterval(tick, 250)
    return () => window.clearInterval(t)
  }, [endAt])

  const set = (s: number) => { setEndAt(null); setLeft(s) }
  const options = DURATIONS.includes(seconds) ? DURATIONS : [...DURATIONS, seconds].sort((a, b) => a - b)
  return (
    <section className={`timer ${left === 0 ? 'done' : ''}`} aria-label="Speaking timer">
      <TimerIcon size={20} aria-hidden="true" />
      <span className="timer-clock" role="timer" aria-live="off">{clock(left)}</span>
      <button className="btn" onClick={() => (running ? setEndAt(null) : setEndAt(Date.now() + (left || seconds) * 1000))}>
        {running ? <><Pause size={17} aria-hidden="true" /> Pause</> : <><Play size={17} aria-hidden="true" /> Start</>}
      </button>
      <button className="btn ghost" onClick={() => set(seconds)}><RotateCcw size={17} aria-hidden="true" /> Reset</button>
      <label>Duration
        <select className="field" value={seconds} onChange={(e) => { const s = Number(e.target.value); onSeconds(s); set(s) }}>
          {options.map((s) => <option key={s} value={s}>{clock(s)}</option>)}
        </select>
      </label>
      <p className="small muted">{note}</p>
      <span className="sr-only" role="status">{left === 0 ? 'Time is up' : ''}</span>
    </section>
  )
}

/* ------------------------------------------------------------ chunk load */

/** A section's chunk can fail to load, e.g. offline or right after a new deployment. */
export class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="wrap narrow empty" role="alert">
        <p>This section could not be loaded.</p>
        <button className="btn" onClick={() => window.location.reload()}>Reload the page</button>
      </div>
    )
  }
}
