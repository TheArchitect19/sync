import { ChevronRight, Star } from 'lucide-react'
import { MODULES } from '@/modules'
import type { SessionDef } from '@/modules/define'
import { SESSIONS } from '@/lib/registry'
import { useOpenSession, useWorkspace, workspace } from '@/lib/workspace'
import { cn } from '@/lib/cn'

function SessionLink({ session, active, favorite }: { session: SessionDef; active: boolean; favorite: boolean }) {
  const open = useOpenSession()
  return (
    <div className={cn('group/link flex items-center rounded-md', active ? 'bg-accent/30 text-white' : 'hover:bg-white/5 hover:text-white')}>
      <button onClick={() => open(session.id)} className="flex-1 truncate py-1 pl-2 text-left">
        {session.title}
      </button>
      {session.type === 'placeholder' && <span className="text-[10px] text-[#6f7b92]">P{session.phase}</span>}
      <button
        title={favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={() => workspace.toggleFavorite(session.id)}
        className={cn('px-1.5 py-1', favorite ? 'text-[#f5b84a]' : 'opacity-0 group-hover/link:opacity-100')}
      >
        <Star className="size-3" fill={favorite ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}

const heading = 'mx-2.5 mb-1 mt-3 text-[10.5px] uppercase tracking-wider text-[#6f7b92]'

/** Left rail: favorites, then a folding tree Module -> Group -> Session. */
export function ModuleRail({ active }: { active: string }) {
  const { favorites, railMini, openModules, closedGroups } = useWorkspace()
  const activeModule = SESSIONS.get(active)?.module

  const onModule = (id: string) => {
    if (railMini) {
      workspace.toggleRail()
      workspace.expandModule(id)
    } else workspace.toggleModule(id)
  }

  return (
    <nav className={cn('shrink-0 overflow-y-auto bg-rail px-2 pb-3 text-rail-ink', railMini ? 'w-[52px]' : 'w-60')}>
      {favorites.length > 0 && !railMini && (
        <>
          <div className={heading}>Favorites</div>
          {favorites.map((id) => (
            <SessionLink key={id} session={SESSIONS.get(id)!} active={id === active} favorite />
          ))}
        </>
      )}
      {!railMini && <div className={heading}>Modules</div>}
      {MODULES.map((m) => {
        const expanded = !railMini && openModules.includes(m.id)
        return (
          <div key={m.id} className={cn(railMini && 'mt-1')}>
            <button
              onClick={() => onModule(m.id)}
              title={m.title}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/5 hover:text-white',
                m.id === activeModule && 'text-white shadow-[inset_3px_0_0_#7b97ff]',
              )}
            >
              <m.icon className="size-[17px] shrink-0" />
              {!railMini && <span className="flex-1 truncate">{m.title}</span>}
              {!railMini && <ChevronRight className={cn('size-3.5 opacity-60 transition-transform', expanded && 'rotate-90')} />}
            </button>
            {expanded &&
              m.groups.map((g) => {
                const key = `${m.id}/${g.title}`
                const groupOpen = !closedGroups.includes(key)
                return (
                  <div key={key} className="ml-[18px] border-l border-white/10 pl-1.5">
                    <button
                      onClick={() => workspace.toggleGroup(key)}
                      className="flex w-full items-center gap-1 px-1 pb-0.5 pt-1.5 text-[10.5px] uppercase tracking-wider text-[#6f7b92] hover:text-rail-ink"
                    >
                      <ChevronRight className={cn('size-3 transition-transform', groupOpen && 'rotate-90')} />
                      {g.title}
                    </button>
                    {groupOpen &&
                      g.sessions.map((s) => (
                        <SessionLink key={s.id} session={s} active={s.id === active} favorite={favorites.includes(s.id)} />
                      ))}
                  </div>
                )
              })}
          </div>
        )
      })}
    </nav>
  )
}
