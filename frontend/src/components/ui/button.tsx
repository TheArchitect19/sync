import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }

export function Button({ variant = 'secondary', className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[13px] font-medium disabled:opacity-50 [&_svg]:size-4',
        variant === 'primary' && 'border-accent bg-accent text-white hover:bg-accent-dark',
        variant === 'secondary' && 'border-line bg-surface hover:border-[#c9d0dc] hover:bg-[#fafbfc]',
        variant === 'ghost' && 'border-transparent hover:bg-canvas',
        className,
      )}
      {...rest}
    />
  )
}

/** Square icon-only button (top bar, dialogs). */
export function IconButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink [&_svg]:size-[18px]', className)}
      {...rest}
    />
  )
}

export function Kbd({ children }: { children: string }) {
  return <kbd className="rounded border border-b-2 border-line bg-surface px-1.5 text-[11px] font-sans text-muted">{children}</kbd>
}
