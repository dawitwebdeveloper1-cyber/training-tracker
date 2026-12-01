import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { MinusIcon, PlusIcon } from './icons'

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`rounded-2xl border border-line bg-surface p-4 ${className}`} {...rest}>
      {children}
    </div>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost' | 'danger' }

export function Button({ variant = 'primary', className = '', ...rest }: BtnProps) {
  const styles = {
    primary: 'bg-accent text-accent-ink',
    soft: 'bg-surface-2 text-ink',
    ghost: 'bg-transparent text-accent',
    danger: 'bg-surface-2 text-bad',
  }[variant]
  return (
    <button
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-opacity active:opacity-70 disabled:opacity-40 ${styles} ${className}`}
      {...rest}
    />
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-end justify-between px-1">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">{children}</h2>
      {right}
    </div>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-sm font-medium text-muted">{children}</span>
}

export function TextInput({ label, className = '', ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className={`block ${className}`}>
      {label && <Label>{label}</Label>}
      <input className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-ink outline-none focus:border-accent" {...rest} />
    </label>
  )
}

export function NumberInput({ label, suffix, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: string; suffix?: string }) {
  return (
    <label className="block min-w-0 flex-1">
      {label && <Label>{label}</Label>}
      <div className="flex h-12 items-center rounded-xl border border-line bg-surface px-3 focus-within:border-accent">
        <input type="text" inputMode="decimal" className="tabular w-full min-w-0 bg-transparent text-lg font-semibold text-ink outline-none" {...rest} />
        {suffix && <span className="ml-1 shrink-0 text-sm text-muted">{suffix}</span>}
      </div>
    </label>
  )
}

export function TextArea({ label, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <textarea rows={2} className="w-full rounded-xl border border-line bg-surface p-3 text-ink outline-none focus:border-accent" {...rest} />
    </label>
  )
}

/** Note field hidden behind a small link until needed, to keep forms calm. */
export function OptionalNote({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(value !== '')
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 text-sm font-medium text-accent">
        + Add note
      </button>
    )
  return <TextArea label="Note (optional)" value={value} onChange={(e) => onChange(e.target.value)} />
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`min-h-10 flex-1 rounded-lg text-sm font-semibold transition-colors ${value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Stepper({ value, onChange, min = 0, label }: { value: number; onChange: (v: number) => void; min?: number; label?: string }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={`Less ${label ?? ''}`}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="grid h-12 w-12 place-items-center rounded-xl bg-surface-2"
      >
        <MinusIcon />
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = parseInt(e.target.value || '0', 10)
          if (Number.isFinite(n)) onChange(Math.max(min, n))
        }}
        className="tabular h-12 w-14 rounded-xl border border-line bg-surface text-center text-lg font-semibold outline-none focus:border-accent"
      />
      <button
        type="button"
        aria-label={`More ${label ?? ''}`}
        onClick={() => onChange(value + 1)}
        className="grid h-12 w-12 place-items-center rounded-xl bg-surface-2"
      >
        <PlusIcon />
      </button>
    </div>
  )
}

export function ProgressBar({ value, good = true }: { value: number; good?: boolean }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-out ${good ? 'bg-accent' : 'bg-muted'}`}
        style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }}
      />
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>
}
