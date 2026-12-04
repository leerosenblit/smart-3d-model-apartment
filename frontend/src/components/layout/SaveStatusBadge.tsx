import { useAppStore } from '../../store/useAppStore'

/** Small autosave indicator next to the project name. */
export function SaveStatusBadge() {
  const status = useAppStore((s) => s.saveStatus)
  const at = useAppStore((s) => s.lastSavedAt)
  if (status === 'idle') return null
  const time = at ? new Date(at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : ''
  const view = {
    dirty: { text: 'ממתין לשמירה…', cls: 'text-slate-500' },
    saving: { text: 'שומר…', cls: 'text-slate-500' },
    saved: { text: `✓ נשמר אוטומטית${time ? ` · ${time}` : ''}`, cls: 'text-emerald-700' },
    error: { text: '⚠ השמירה נכשלה — נסה שוב', cls: 'text-red-600' },
  }[status]
  return (
    <span className={`whitespace-nowrap text-[11px] font-medium ${view.cls}`} role="status" data-testid="save-status">
      {view.text}
    </span>
  )
}
