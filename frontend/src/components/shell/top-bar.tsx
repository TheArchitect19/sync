import { Bell, ChevronDown, Menu, Search } from 'lucide-react'
import { workspace } from '@/lib/workspace'
import { IconButton, Kbd } from '@/components/ui/button'

function BrandMark() {
  return (
    <span className="relative size-[26px] rounded-[7px] bg-linear-to-br from-accent to-[#18a0b4]">
      <span className="absolute inset-[7px] rounded-full border-[2.5px] border-white border-r-transparent" />
    </span>
  )
}

export function TopBar({ onSearch }: { onSearch: () => void }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
      <IconButton title="Collapse menu" onClick={workspace.toggleRail}>
        <Menu />
      </IconButton>
      <div className="flex items-center gap-2 text-[15px] font-bold tracking-tight">
        <BrandMark />
        SyncOne <span className="text-xs font-medium text-faint">ERP</span>
      </div>
      <button className="hidden h-8 items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 text-muted md:flex">
        Plant 1000 · Main Plant <ChevronDown className="size-3.5" />
      </button>
      <button
        onClick={onSearch}
        className="flex h-8 items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 text-faint md:min-w-80"
      >
        <Search className="size-4" />
        <span className="hidden md:inline">Search or jump to…</span>
        <span className="ml-auto hidden md:inline">
          <Kbd>Ctrl K</Kbd>
        </span>
      </button>
      <div className="flex-1" />
      <IconButton title="Notifications">
        <Bell />
      </IconButton>
      <span className="grid size-8 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">AK</span>
    </header>
  )
}
