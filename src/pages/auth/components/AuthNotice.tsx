import { useEffect, useState } from 'react'
import { LogOut, X } from 'lucide-react'
import { clearAuthNotice, peekAuthNotice } from '@/lib/authNotice'

// Explains why the user is back on the login page — e.g. their workspace was
// suspended while they were signed in (set by api/client.ts when it ends the
// session). Shown once: read on mount, then cleared so a reload doesn't repeat it.
export function AuthNotice() {
  const [notice] = useState(peekAuthNotice)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    clearAuthNotice()
  }, [])

  if (!notice || dismissed) return null
  return (
    <div
      role="alert"
      className="mb-4 flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 text-left shadow-lg shadow-stone-900/5 animate-in fade-in slide-in-from-top-2 duration-300"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 ring-1 ring-amber-200">
        <LogOut className="size-4 text-amber-600" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-stone-900">Session ended</p>
        <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{notice}</p>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss message"
        className="-mr-1 -mt-1 rounded-lg p-1 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
