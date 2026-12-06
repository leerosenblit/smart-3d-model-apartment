import { useEffect } from 'react'
import { useAppStore } from '../store/useAppStore'
import { flushSave, restoreLastProject } from '../utils/projectSave'

const DEBOUNCE_MS = 1500
const RETRY_MS = 5000

/** Saves the plan a moment after every change, when the tab is hidden and on unload; reopens it after a reload. */
export function useAutoSave() {
  useEffect(() => {
    void restoreLastProject()
    let timer: ReturnType<typeof setTimeout> | undefined
    const tracked = (s: ReturnType<typeof useAppStore.getState>) =>
      [s.projectName, s.floorplanUrl, s.pixelsPerCm, s.ceilingHeightCm, s.walls, s.openings, s.placedItems, s.roomStyles, s.northDeg] as const
    // a failed autosave (server restarting, brief outage) is retried every few seconds until it goes through
    const saveAndRetry = () => {
      void flushSave()
        .catch(() => undefined)
        .then(() => {
          if (useAppStore.getState().saveStatus === 'error') timer = setTimeout(saveAndRetry, RETRY_MS)
        })
    }
    let prev = tracked(useAppStore.getState())
    const unsub = useAppStore.subscribe((s) => {
      const cur = tracked(s)
      if (cur.every((v, i) => v === prev[i])) return
      prev = cur
      if (useAppStore.getState().saveStatus !== 'saving') useAppStore.getState().setSaveStatus('dirty')
      clearTimeout(timer)
      timer = setTimeout(saveAndRetry, DEBOUNCE_MS)
    })
    const flushNow = () => {
      clearTimeout(timer)
      void flushSave().catch(() => undefined)
    }
    const onHide = () => document.visibilityState === 'hidden' && flushNow()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flushNow)
    return () => {
      unsub()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flushNow)
    }
  }, [])
}
