import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './button'

/** Centred dialog (root CLAUDE.md §3.6): header / body / footer; Esc and a backdrop click close it. */
export function Dialog({ title, onClose, footer, children }: { title: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[90vh] w-full max-w-[660px] flex-col rounded-xl bg-surface shadow-xl">
        <div className="flex items-center border-b border-line2 px-4 py-3">
          <h2 className="m-0 flex-1 text-[15px] font-semibold">{title}</h2>
          <IconButton title="Close" onClick={onClose}>
            <X />
          </IconButton>
        </div>
        <div className="overflow-auto p-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-line2 px-4 py-3">{footer}</div>
      </div>
    </div>
  )
}
