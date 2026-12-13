import { useEffect, useState } from 'react'

// One toast at a time, bottom centre (root CLAUDE.md §3.6). Call toast() from anywhere; <Toaster/> lives in the shell.
let show: ((message: string) => void) | null = null

export function toast(message: string) {
  show?.(message)
}

export function Toaster() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    show = (m) => {
      setMessage(m)
      clearTimeout(timer)
      timer = setTimeout(() => setMessage(null), 3200)
    }
    return () => {
      show = null
      clearTimeout(timer)
    }
  }, [])

  if (!message) return null
  return (
    <div className="fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-[13px] text-white shadow-xl" role="status">
      {message}
    </div>
  )
}
