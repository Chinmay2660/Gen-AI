import { useEffect, useRef, useState } from 'react'
import './Dropdown.css'

interface Option<T> { value: T; label: string }

/** Styled replacement for <select>: click-outside and Esc close it, arrow keys move, Enter picks. */
function Dropdown<T extends string | number>({ value, options, onChange, label }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  const pick = (v: T) => { onChange(v); setOpen(false) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }  // don't also close the surrounding modal
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) { setHi(options.findIndex((o) => o.value === value)); return setOpen(true) }
      setHi((h) => (h + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
    } else if (e.key === 'Enter' && open) { e.preventDefault(); pick(options[hi].value) }
  }

  return (
    <div className="dd" ref={ref} onKeyDown={onKey}>
      <button type="button" className="dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => { setHi(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(!open) }}>
        <span>{current?.label}</span><span className="dd-arrow" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="dd-menu" role="listbox" aria-label={label}>
          {options.map((o, i) => (
            <button type="button" key={String(o.value)} role="option" aria-selected={o.value === value} className={`dd-item${o.value === value ? ' active' : ''}${i === hi ? ' hi' : ''}`} onMouseEnter={() => setHi(i)} onClick={() => pick(o.value)}>
              <span>{o.label}</span>{o.value === value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export default Dropdown
