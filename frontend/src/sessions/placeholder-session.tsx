import { moduleOf } from '@/lib/registry'
import { useOpenSession } from '@/lib/workspace'
import type { SessionDef } from '@/modules/define'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page'

/** Every menu entry opens from day one; unbuilt sessions say when they arrive. */
export function PlaceholderSession({ session }: { session: SessionDef }) {
  const open = useOpenSession()
  const module = moduleOf(session)
  const Icon = module.icon
  const siblings = module.groups.find((g) => g.title === session.group)!.sessions.filter((s) => s.id !== session.id)

  return (
    <>
      <PageHeader title={session.title} subtitle={`${module.title} › ${session.group}`} />
      <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface px-6 py-14 text-center">
        <Icon className="size-8 text-accent" />
        <h2 className="m-0 text-base font-semibold">Coming in phase {session.phase}</h2>
        <p className="m-0 max-w-md text-muted">
          This session is in the menu so the whole ERP can be explored. It will be built in phase {session.phase} of the plan.
        </p>
        {siblings.length > 0 && (
          <div className="mt-5">
            <p className="m-0 text-[11px] font-semibold uppercase tracking-wider text-faint">Also in {session.group}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {siblings.map((s) => (
                <Button key={s.id} onClick={() => open(s.id)}>
                  {s.title}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
