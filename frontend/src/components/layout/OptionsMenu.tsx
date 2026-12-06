import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import { useAppStore } from '../../store/useAppStore'
import type { ProjectSummary } from '../../types'
import { formatIls } from '../../utils/format'
import type { OptionScene } from '../../utils/optionCompare'
import { compareOptions } from '../../utils/optionCompare'
import { optionLabel, optionNumber, optionsOf, withOptionLabel } from '../../utils/projectOptions'
import { applyLayoutToOptions, openProject, saveAsNewOption } from '../../utils/projectSave'
import { CompareOptionsModal } from './CompareOptionsModal'

/** Several saved variants ("options") of the same plan: switch, label, compare budgets, branch a new one. */
export function OptionsMenu() {
  const name = useAppStore((s) => s.projectName)
  const projectId = useAppStore((s) => s.projectId)
  const items = useAppStore((s) => s.placedItems)
  const toast = useAppStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<ProjectSummary[] | null>(null)
  const [scenes, setScenes] = useState<Record<number, OptionScene>>({})
  const [busy, setBusy] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [label, setLabel] = useState(optionLabel(name))
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => setLabel(optionLabel(name)), [name])

  const refresh = () =>
    api
      .listProjects()
      .then((all) => {
        setList(all)
        // the other options' furniture, for their budgets (the open one comes from the live state)
        const sibs = optionsOf(useAppStore.getState().projectName, all).filter((p) => p.id !== useAppStore.getState().projectId)
        return Promise.all(sibs.map((p) => api.getProject(p.id).then((r) => ({ id: r.id, name: r.name, items: r.scene.placedItems as OptionScene['items'] }))))
      })
      .then((loaded) => setScenes(Object.fromEntries(loaded.map((o) => [o.id, o]))))
      .catch(() => setList((l) => l ?? []))

  useEffect(() => {
    if (!open) return
    void refresh()
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !comparing && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const siblings = list ? optionsOf(name, list) : []
  const sceneOf = (p: ProjectSummary): OptionScene | undefined =>
    p.id === projectId ? { id: p.id, name, items } : scenes[p.id]
  const loaded = siblings.map(sceneOf).filter((o): o is OptionScene => !!o)
  const totals = compareOptions(loaded).totals
  const totalOf = (p: ProjectSummary) => {
    const i = loaded.findIndex((o) => o.id === p.id)
    return i >= 0 ? totals[i] : undefined
  }
  const cheapest = loaded.length > 1 ? Math.min(...totals.map((t) => t.total)) : null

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

  const switchTo = async (id: number) => {
    if (id === projectId) return
    setBusy(true)
    try {
      await openProject(id)
      setComparing(false)
      setOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'שגיאה בטעינה', 'error')
    } finally {
      setBusy(false)
    }
  }

  const saveLabel = () => {
    const next = withOptionLabel(name, label)
    if (next !== name) useAppStore.getState().setProjectName(next)
  }

  const applyLayout = async () => {
    const others = siblings.filter((p) => p.id !== projectId)
    if (!others.length) return
    if (!window.confirm(`הקירות, הפתחים, החדרים והריצוף של האפשרות הזו יועתקו ל-${others.length} האפשרויות האחרות (הריהוט שלהן לא ישתנה). להמשיך?`)) return
    setBusy(true)
    try {
      const n = await applyLayoutToOptions(others.map((p) => p.id))
      toast(`הקירות עודכנו ב-${n} אפשרויות`, 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'שגיאה בעדכון', 'error')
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
        <div className="absolute start-0 top-full z-40 mt-1 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl" data-testid="options-panel">
          <button className="btn btn-primary mb-2 w-full" onClick={branch} disabled={busy} data-testid="save-as-option">
            ＋ שמור כאפשרות חדשה
          </button>
          <p className="mb-1 px-1 text-[11px] text-slate-500">השינויים נשמרים אוטומטית. אפשרות חדשה היא עותק שאפשר לשנות בלי לפגוע במקור.</p>
          {list === null && <p className="py-3 text-center text-xs text-slate-400">טוען…</p>}
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {siblings.map((p) => {
              const t = totalOf(p)
              // the open option's name may have just been relabelled: take it from the live state
              const lbl = optionLabel(p.id === projectId ? name : p.name)
              return (
                <li key={p.id}>
                  <button
                    className={`flex w-full items-center gap-2 rounded-lg border p-2 text-start text-sm ${
                      p.id === projectId ? 'border-brand-500 bg-brand-50 font-semibold' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                    onClick={() => switchTo(p.id)}
                    disabled={busy}
                    data-testid="option-row"
                  >
                    <span className="rounded bg-slate-100 px-1.5 text-[11px] font-bold">{optionNumber(p.name)}</span>
                    <span className="min-w-0 flex-1 truncate">{lbl || (p.id === projectId ? name : p.name)}</span>
                    {t && (
                      <span className={`shrink-0 text-xs ${cheapest !== null && t.total === cheapest ? 'font-bold text-emerald-700' : 'text-slate-500'}`}>
                        {formatIls(t.total)}
                      </span>
                    )}
                    {p.id === projectId && <span className="text-[11px] text-brand-700">פעיל</span>}
                  </button>
                </li>
              )
            })}
          </ul>
          {projectId != null && (
            <div className="mt-2 flex items-end gap-1 border-t border-slate-200 pt-2">
              <label className="flex-1 text-[11px] text-slate-600">
                שם קצר לאפשרות הפעילה
                <input
                  className="field mt-0.5 !py-1 text-sm"
                  placeholder="למשל: ספה פינתית, פינת אוכל ליד החלון"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  onBlur={saveLabel}
                  onKeyDown={(e) => e.key === 'Enter' && saveLabel()}
                  data-testid="option-label"
                />
              </label>
            </div>
          )}
          {siblings.length > 1 && (
            <div className="mt-2 flex gap-1">
              <button className="btn flex-1" onClick={() => setComparing(true)} disabled={busy || loaded.length < siblings.length} data-testid="compare-options">
                ⚖ השוואת אפשרויות
              </button>
              <button className="btn flex-1" onClick={applyLayout} disabled={busy} title="אחרי תיקון קירות (למשל אחרי מדידה בדירה): להעתיק את הקירות, הפתחים, החדרים והריצוף לכל האפשרויות" data-testid="apply-layout">
                🧱 קירות לכל האפשרויות
              </button>
            </div>
          )}
        </div>
      )}
      {comparing && <CompareOptionsModal options={loaded} activeId={projectId} onOpen={switchTo} onClose={() => setComparing(false)} />}
    </div>
  )
}
