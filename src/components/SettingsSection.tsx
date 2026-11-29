import type { ComponentType, ReactNode } from 'react'

type IconType = ComponentType<{ className?: string }>

// Grouped settings card — iOS-style: a small heading above a glass card whose
// rows are separated by hairlines. Shared by the settings page and onboarding.
export function SettingsSection({
  title,
  description,
  danger = false,
  children,
}: {
  title: string
  description?: string
  danger?: boolean
  children: ReactNode
}) {
  return (
    <section>
      <div className="mb-2 px-1">
        <h2
          className={`text-[11px] font-semibold uppercase tracking-wide ${
            danger ? 'text-red-600' : 'text-neutral-500'
          }`}
        >
          {title}
        </h2>
        {description && <p className="mt-0.5 text-xs text-neutral-500">{description}</p>}
      </div>
      <div
        className={`glass bleed-x divide-y divide-black/5 overflow-hidden rounded-3xl ${
          danger ? 'ring-1 ring-inset ring-red-500/20' : ''
        }`}
      >
        {children}
      </div>
    </section>
  )
}

export function SettingsRow({
  icon: Icon,
  title,
  description,
  action,
  danger = false,
  children,
}: {
  icon?: IconType
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  danger?: boolean
  children?: ReactNode
}) {
  return (
    <div className="p-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              danger ? 'bg-red-500/10 text-red-600' : 'bg-accent-500/10 text-accent-700'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${danger ? 'text-red-600' : ''}`}>{title}</p>
          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children && <div className={Icon ? 'mt-3 sm:pl-12' : 'mt-3'}>{children}</div>}
    </div>
  )
}

// Segmented pill picker used for permission / theme choices.
export function SegmentedControl<T extends string>({
  value,
  options,
  onChangeAction,
  disabled,
  label,
}: {
  value: T | null
  options: readonly { value: T; label: string; icon?: IconType }[]
  onChangeAction: (next: T) => void
  disabled?: boolean
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-black/5 p-1">
      {options.map(({ value: v, label: optionLabel, icon: Icon }) => {
        const active = v === value
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => !active && onChangeAction(v)}
            disabled={disabled}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all disabled:opacity-50 ${
              active
                ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-neutral-100 dark:shadow-none'
                : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {optionLabel}
          </button>
        )
      })}
    </div>
  )
}

export function Toggle({
  on,
  disabled,
  label,
  onToggleAction,
}: {
  on: boolean
  disabled?: boolean
  label: string
  onToggleAction: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggleAction}
      disabled={disabled}
      className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50 ${
        on ? 'bg-accent-500' : 'bg-neutral-300'
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-7 w-7 rounded-full bg-white shadow transition-transform duration-200 ${
          on ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}
