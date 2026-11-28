import './controls.css'

/** Сегментований перемикач iOS. Біла «плашка» плавно їде до вибраного пункту. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  ariaLabel?: string
}) {
  const index = Math.max(
    options.findIndex((o) => o.value === value),
    0,
  )
  return (
    <div className="segmented" role="radiogroup" aria-label={ariaLabel} style={{ '--n': options.length, '--i': index } as React.CSSProperties}>
      <div className="segmented__thumb" />
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} className={o.value === value ? 'is-active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Тонка смужка прогресу (0…1). */
export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={'progress ' + className} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress__fill" style={{ transform: `scaleX(${Math.min(Math.max(value, 0), 1)})` }} />
    </div>
  )
}

/** Маленька позначка мови (УКР, РОС, ENG…). */
export function LangBadge({ label }: { label: string }) {
  return <span className="lang-badge">{label}</span>
}

/** Велика кнопка-пігулка. */
export function PillButton({ children, onClick, secondary = false }: { children: React.ReactNode; onClick?: () => void; secondary?: boolean }) {
  return (
    <button className={'pill' + (secondary ? ' pill--secondary' : '')} onClick={onClick}>
      {children}
    </button>
  )
}
