import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import { useAppStore } from '../../store/useAppStore'
import type { ProjectSummary } from '../../types'
import { optionNumber, optionsOf } from '../../utils/projectOptions'
import { openProject, saveAsNewOption } from '../../utils/projectSave'

/** Several saved variants ("options") of the same plan: switch between them or branch a new one. */
export function OptionsMenu() {
  const name = useAppStore((s) => s.projectName)
  const projectId = useAppStore((s) => s.projectId)
  const toast = useAppStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<ProjectSummary[] | null>(null)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const refresh = () =>
    api
      .listProjects()
      .then(setList)
      .catch(() => setList([]))

  useEffect(() => {
    if (!open) return
    void refresh()
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const siblings = list ? optionsOf(name, list) : []

  const branch = async () => {
    setBusy(true)
    try {
      const n = await saveAsNewOption()
      toast(`נשמרה אפשרות חדשה: "${n}" — ממשיכים לעבוד עליה, המקור נשאר כפי שהיה`, 'success')
      void refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'שגיאה בשמירה', 'error')
    } finally {
      setBusy(false)
    }
  }

  const switchTo = async (p: ProjectSummary) => {
    if (p.id === projectId) return
    setBusy(true)
    try {
      await openProject(p.id)
      setOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'שגיאה בטעינה', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative" ref={box}>
      <button className="btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} data-testid="options-menu">
        🗂 אפשרויות{siblings.length > 1 ? ` (${siblings.length})` : ''}
      </button>
      {open && (
        <div className="absolute start-0 top-full z-40 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl" data-testid="options-panel">
          <button className="btn btn-primary mb-2 w-full" onClick={branch} disabled={busy} data-testid="save-as-option">
            ＋ שמור כאפשרות חדשה
          </button>
          <p className="mb-1 px-1 text-[11px] text-slate-500">השינויים נשמרים אוטומטית. אפשרות חדשה היא עותק שאפשר לשנות בלי לפגוע במקור.</p>
          {list === null && <p className="py-3 text-center text-xs text-slate-400">טוען…</p>}
          <ul className="max-h-60 space-y-1 overflow-y-auto">
            {siblings.map((p) => (
              <li key={p.id}>
                <button
                  className={`flex w-full items-center gap-2 rounded-lg border p-2 text-start text-sm ${
                    p.id === projectId ? 'border-brand-500 bg-brand-50 font-semibold' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                  onClick={() => switchTo(p)}
                  disabled={busy}
                >
                  <span className="rounded bg-slate-100 px-1.5 text-[11px] font-bold">{optionNumber(p.name)}</span>
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  {p.id === projectId && <span className="text-[11px] text-brand-700">פעיל</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
