import type { ReactNode } from 'react'

export type SegmentOption<T extends string | number> = { value: T; label: ReactNode }

type Props<T extends string | number> = {
  /** Shared `name` of the native radio inputs (one group per name). */
  name: string
  options: readonly SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Id of a visible label for the group, or… */
  labelledBy?: string
  /** …an accessible name when there is no visible label. */
  label?: string
  className?: string
}

/**
 * Segmented control built from native radio inputs, so the browser provides
 * radio semantics and keyboard behaviour: Tab enters the group on the checked
 * option, arrow keys move focus and selection, Space selects, and Tab leaves
 * the group. The input covers its segment (transparent) so clicks hit it.
 */
export function SegmentedRadio<T extends string | number>({
  name,
  options,
  value,
  onChange,
  labelledBy,
  label,
  className,
}: Props<T>) {
  return (
    <div
      className={className ? `segmented ${className}` : 'segmented'}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
    >
      {options.map((option) => {
        const checked = option.value === value
        return (
          <label key={String(option.value)} className={checked ? 'segment active' : 'segment'}>
            <input
              className="segment-input"
              type="radio"
              name={name}
              value={String(option.value)}
              checked={checked}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        )
      })}
    </div>
  )
}
