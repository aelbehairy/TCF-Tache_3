// Components used by more than one section.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink, Languages, Gauge, Lightbulb, Pause, Play, RotateCcw, Square, Star, Timer as TimerIcon, Volume2 } from 'lucide-react'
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

/* ---------------------------------------------------------------- speak */

const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
const VOICE_KEY = 'tcf-tache3:voice'
const RATE_KEY = 'tcf-tache3:rate'
/** Reading speeds: the speech rate and its name. */
const RATES = [[0.6, 'Très lent'], [0.75, 'Lent'], [0.9, 'Un peu lent'], [1, 'Normal'], [1.2, 'Rapide'], [1.4, 'Très rapide']] as const
const DEFAULT_RATE = 0.9
const savedRate = (): number => {
  try {
    const r = Number(localStorage.getItem(RATE_KEY))
    return RATES.some(([x]) => x === r) ? r : DEFAULT_RATE
  } catch { return DEFAULT_RATE }
}

// macOS lists joke voices (Grandma, Rocko…) as French: they sound bad, so they are never used.
const NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox|good news)\b/i
/** How natural a voice sounds: neural (Edge) and Premium/Enhanced (Apple) voices first, then Google, then the rest. */
function voiceScore(v: SpeechSynthesisVoice) {
  let s = 0
  if (/natural|neural/i.test(v.name)) s += 100
  if (/premium|enhanced|amélioré|optimis/i.test(v.name)) s += 90
  if (/google/i.test(v.name)) s += 60
  if (/online/i.test(v.name)) s += 20
  // Apple's and Windows' standard voices; Jacques is an older, robotic one.
  if (/\b(thomas|amélie|amelie|audrey|aurélie|aurelie|marie|denise|henri|hortense|julie|paul|sylvie|antoine|chantal|nicolas)\b/i.test(v.name)) s += 30
  if (/\bjacques\b/i.test(v.name)) s -= 20
  if (/^fr[-_]FR$/i.test(v.lang)) s += 10
  else if (/^fr[-_]CA$/i.test(v.lang)) s += 5
  return s
}
/** The French voices of this device, best first. */
function frenchVoices() {
  return window.speechSynthesis.getVoices()
    .filter((v) => /^fr\b/i.test(v.lang) && !NOVELTY.test(v.name))
    .sort((a, b) => voiceScore(b) - voiceScore(a))
}
const savedVoice = () => { try { return localStorage.getItem(VOICE_KEY) ?? '' } catch { return '' } }
/** The voice chosen in the voice menu, or else the best one. */
function frenchVoice() {
  const voices = frenchVoices()
  return voices.find((v) => v.voiceURI === savedVoice()) ?? voices[0]
}
/** The voice list loads late in Chrome: wait for it (at most 1.5 s) the first time. */
function voicesReady(): Promise<void> {
  const synth = window.speechSynthesis
  if (synth.getVoices().length) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => { synth.removeEventListener('voiceschanged', done); resolve() }
    synth.addEventListener('voiceschanged', done)
    window.setTimeout(done, 1500)
  })
}
/**
 * Splits the text into sentences of at most ~180 characters: Chrome stops a long utterance after
 * about 15 seconds, and short ones also sound more natural.
 */
function sentences(text: string) {
  const out: string[] = []
  for (const line of text.split(/\n+/)) {
    // A sentence ends at a space after . ! ? or …, which may be followed by a closing quote or bracket.
    for (const s of line.split(/(?<=[.!?…][»"”)]?)\s+/)) {
      let rest = s.trim()
      while (rest.length > 180) {
        const cut = Math.max(rest.lastIndexOf(', ', 180), rest.lastIndexOf(' ', 180))
        if (cut <= 0) break
        out.push(rest.slice(0, cut + 1).trim())
        rest = rest.slice(cut + 1).trim()
      }
      if (rest) out.push(rest)
    }
  }
  return out
}

let session = 0
/** Resets the button of the text being read. */
let active: (() => void) | null = null
/** Reads the text with the best French voice; returns a function that stops it. */
function speakFrench(text: string, onEnd: () => void): () => void {
  const synth = window.speechSynthesis
  active?.()
  const id = ++session
  let finished = false
  const onDone = () => { if (finished) return; finished = true; if (active === onDone) active = null; onEnd() }
  active = onDone
  synth.cancel() // stops any other text being read
  voicesReady().then(() => {
    if (id !== session) return
    const voice = frenchVoice()
    const rate = savedRate()
    const parts = sentences(text)
    // Kept in this closure: Chrome forgets the events of an utterance that is garbage collected.
    const queue = parts.map((p, i) => {
      const u = new SpeechSynthesisUtterance(p)
      u.lang = voice?.lang.replace('_', '-') ?? 'fr-FR'
      if (voice) u.voice = voice
      u.rate = rate
      u.onerror = (e) => { if (id === session && e.error !== 'interrupted' && e.error !== 'canceled') { session++; onDone() } }
      if (i === parts.length - 1) u.onend = () => { if (id === session) { session++; onDone() } }
      return u
    })
    if (!queue.length) { onDone(); return }
    synth.resume() // Chrome can be left paused after a cancel
    queue.forEach((u) => synth.speak(u))
  })
  return () => { if (id === session) { session++; synth.cancel() } onDone() }
}

/**
 * The reading speed and voice for every speaker button of the site, remembered on this device, with a
 * button to try them. The voice menu shows only with two French voices or more.
 */
export function SpeechSettings() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [chosen, setChosen] = useState(savedVoice)
  const [rate, setRate] = useState(savedRate)
  useEffect(() => {
    if (!canSpeak) return
    const load = () => setVoices(frenchVoices())
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])
  if (!canSpeak) return <p className="muted">This browser cannot read text aloud.</p>
  const value = voices.some((v) => v.voiceURI === chosen) ? chosen : voices[0]?.voiceURI
  const good = voices.length > 0 && voiceScore(voices[0]) >= 60
  return (
    <div className="speech-settings" role="group" aria-label="Speech settings">
    <label className="voice-pick">
      <Gauge size={16} aria-hidden="true" />
      <span>Vitesse · <span lang="ar" dir="rtl">السرعة</span></span>
      <select aria-label="Reading speed" value={rate} onChange={(e) => {
        const r = Number(e.target.value)
        setRate(r)
        try { localStorage.setItem(RATE_KEY, String(r)) } catch { /* private mode */ }
      }}>
        {RATES.map(([r, name]) => <option key={r} value={r} lang="fr">{name} (×{r})</option>)}
      </select>
    </label>
    {voices.length > 1 && <label className="voice-pick" title={good ? undefined : 'For a clearer voice: on a Mac, add a French "Premium" voice in System Settings › Accessibility › Spoken Content; on Windows, use Microsoft Edge.'}>
      <Volume2 size={16} aria-hidden="true" />
      <span>Voix · <span lang="ar" dir="rtl">الصوت</span></span>
      <select aria-label="Voice" value={value} onChange={(e) => {
        setChosen(e.target.value)
        try { localStorage.setItem(VOICE_KEY, e.target.value) } catch { /* private mode */ }
      }}>
        {voices.map((v, i) => (
          <option key={v.voiceURI} value={v.voiceURI}>{v.name.replace(/^Microsoft\s+|\s+Online\s*\(Natural\)/g, '').replace(/\s+-\s+French.*$/, '')} ({v.lang.replace('_', '-')}){i === 0 ? ' ★' : ''}</option>
        ))}
      </select>
    </label>}
    <SpeakButton text="Bonjour ! Voici la voix et la vitesse de lecture choisies." label="Try the voice and speed" className="small">Essayer · <span lang="ar" dir="rtl">جرّب</span></SpeakButton>
    </div>
  )
}

/** Reads French text aloud with the device's best French voice; a second tap stops it. Hidden where speech is not supported. */
export function SpeakButton({ text, label, className = '', children }: {
  text: string; label: string; className?: string
  /** A visible label: the button is then a text button ("Listen to all") instead of an icon. */
  children?: ReactNode
}) {
  const [speaking, setSpeaking] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  if (!canSpeak) return null
  const onClick = () => {
    if (stop.current) { stop.current(); return }
    setSpeaking(true)
    stop.current = speakFrench(text, () => { stop.current = null; setSpeaking(false) })
  }
  if (children) return (
    <button className={`btn ghost speak ${speaking ? 'is-speaking' : ''} ${className}`} onClick={onClick} aria-pressed={speaking} aria-label={speaking ? 'Stop reading' : label}>
      {speaking ? <Square size={16} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />} {speaking ? 'Stop' : children}
    </button>
  )
  return (
    <button className={`icon-btn speak ${speaking ? 'is-speaking' : ''} ${className}`} onClick={onClick} aria-pressed={speaking} aria-label={speaking ? 'Stop reading' : label} title={speaking ? 'Stop' : 'Écouter · استمع · Listen'}>
      {speaking ? <Square size={16} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
    </button>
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
