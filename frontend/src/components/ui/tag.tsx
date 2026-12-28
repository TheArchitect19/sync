import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral'

const TONES: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  info: 'bg-info-soft text-info',
  neutral: 'bg-neutral-soft text-muted',
}

// Status words -> colour by meaning (root CLAUDE.md §3.6). Unknown words are neutral.
const STATUS_TONE: Record<string, Tone> = {
  Active: 'ok', Released: 'ok', Done: 'ok', Valid: 'ok', Accepted: 'ok', Confirmed: 'ok', Approved: 'ok',
  Ordered: 'ok', Received: 'ok', Posted: 'ok', Shipped: 'ok', Completed: 'ok', 'Ready to ship': 'ok', Paid: 'ok', Balanced: 'ok',
  Open: 'warn', Pending: 'warn', Sent: 'warn', Picked: 'warn', 'In transit': 'warn', 'Part paid': 'warn', 'Awaiting approval': 'warn',
  Planned: 'info', Draft: 'info',
  Late: 'bad', Blocked: 'bad', Error: 'bad', Inactive: 'bad', Lost: 'bad', Rejected: 'bad', 'Out of balance': 'bad',
}

export function Tag({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-px text-xs font-semibold', TONES[tone])}>
      {children}
    </span>
  )
}

export function StatusTag({ value }: { value: string }) {
  return <Tag tone={STATUS_TONE[value]}>{value}</Tag>
}
