import { useEffect, useRef, useState } from 'react'
import { Sidebar } from './components/catalog/Sidebar'
import { Editor2D } from './components/editor2d/Editor2D'
import { SelectionPanel } from './components/layout/SelectionPanel'
import { Toasts } from './components/layout/Toasts'
import { TopBar } from './components/layout/TopBar'
import { Viewer3D } from './components/viewer3d/Viewer3D'
import { useAutoSave } from './hooks/useAutoSave'
import { useModelOrchestrator } from './hooks/useModelGeneration'
import { useAppStore } from './store/useAppStore'

const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)

/** Measure the floorplan image once a URL is known (e.g. after loading a saved project). */
function useFloorplanSize() {
  const url = useAppStore((s) => s.floorplanUrl)
  const size = useAppStore((s) => s.floorplanSize)
  useEffect(() => {
    if (!url || size) return
    let alive = true
    const img = new Image()
    img.onload = () => alive && useAppStore.getState().setFloorplanSize({ w: img.naturalWidth, h: img.naturalHeight })
    img.src = url
    return () => {
      alive = false
    }
  }, [url, size])
}

const SIDEBAR_KEY = 'roomcraft.sidebarOpen'

/** The catalog / budget sidebar can be hidden to give the apartment the whole width; the choice is remembered. */
function useSidebarOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) !== '0'
    } catch {
      return true
    }
  })
  const set = (v: boolean) => {
    setOpen(v)
    try {
      localStorage.setItem(SIDEBAR_KEY, v ? '1' : '0')
    } catch {
      /* private mode: the choice just is not remembered */
    }
  }
  return [open, set]
}

/**
 * Full-screen view of the apartment: the top bar and the sidebar disappear so the workspace fills the window, and the
 * browser itself goes full screen too when it allows it (Esc leaves both). Works without the browser API as well.
 */
function useFullscreen(root: React.RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false)
  const viaBrowser = useRef(false)
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && viaBrowser.current) {
        viaBrowser.current = false
        setActive(false)
      }
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  const toggle = () => {
    if (active) {
      setActive(false)
      if (document.fullscreenElement) {
        viaBrowser.current = false
        void document.exitFullscreen()
      }
      return
    }
    setActive(true)
    void root.current
      ?.requestFullscreen?.()
      .then(() => (viaBrowser.current = true))
      .catch(() => undefined) // the page-level full view stays even if the browser refuses
  }
  return { active, toggle }
}

/** Arrow key -> plan direction (x right, z down, as the 2D plan shows it). */
const NUDGE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

function useShortcuts(toggleFullscreen: () => void, exitFull?: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return
      const st = useAppStore.getState()
      const mod = e.ctrlKey || e.metaKey
      // letters by physical key: with a Hebrew layout Ctrl+Z arrives as e.key "ז"
      const letter = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase()
      if (mod && letter === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
      } else if (mod && letter === 'y') {
        e.preventDefault()
        st.redo()
      } else if (mod && letter === 'd') {
        e.preventDefault()
        if (st.selected?.type === 'item') st.duplicateItem(st.selected.id)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.selected) {
          e.preventDefault()
          st.deleteSelected()
        }
      } else if (!mod && letter === 'f') {
        toggleFullscreen()
      } else if (!mod && letter === 'r') {
        if (st.selected?.type === 'item') st.rotateItem90(st.selected.id)
      } else if (e.key in NUDGE && !mod && !e.defaultPrevented && st.selected?.type === 'item') {
        // arrows move the selection slowly: 1 cm a press, 10 cm with Shift (walk mode has already taken them)
        e.preventDefault()
        const [dx, dz] = NUDGE[e.key]
        const step = e.shiftKey ? 10 : 1
        st.nudgeSelected(dx * step, dz * step)
      } else if (e.key === 'Escape') {
        st.setSelected(null)
        if (exitFull) exitFull()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleFullscreen, exitFull])
}

export default function App() {
  const viewMode = useAppStore((s) => s.viewMode)
  const setViewMode = useAppStore((s) => s.setViewMode)
  useModelOrchestrator()
  useAutoSave()
  useFloorplanSize()
  const root = useRef<HTMLDivElement>(null)
  const fullscreen = useFullscreen(root)
  const [sidebarOpen, setSidebarOpen] = useSidebarOpen()
  useShortcuts(fullscreen.toggle, fullscreen.active ? fullscreen.toggle : undefined)

  const show2d = viewMode === '2d' || viewMode === 'split'
  const show3d = viewMode === '3d' || viewMode === 'split'

  return (
    <div ref={root} className="flex h-full flex-col bg-white" dir="rtl">
      {!fullscreen.active && <TopBar />}
      <div className="flex min-h-0 flex-1">
        {sidebarOpen && !fullscreen.active && <Sidebar />}
        <main className="relative flex min-w-0 flex-1 bg-white" data-testid="workspace">
          {show2d && (
            <section className={`min-w-0 ${show3d ? 'w-1/2 border-e border-slate-300' : 'w-full'}`}>
              <Editor2D />
            </section>
          )}
          {show3d && (
            <section className={`min-w-0 ${show2d ? 'w-1/2' : 'w-full'}`}>
              <Viewer3D />
            </section>
          )}
          {/* close the plan to look at the 3D view only, and bring it back */}
          {show2d && show3d && (
            <button
              className="absolute left-1/2 top-1/2 z-30 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-base shadow-md hover:bg-slate-50"
              onClick={() => setViewMode('3d')}
              title="סגור את התוכנית — תצוגת תלת-ממד בלבד"
              aria-label="סגור את התוכנית"
              data-testid="close-plan"
            >
              ✕
            </button>
          )}
          {!show2d && (
            <button
              className="btn absolute start-2 top-1/2 z-30 -translate-y-1/2 shadow-md"
              onClick={() => setViewMode('split')}
              title="הצג שוב את התוכנית"
              data-testid="show-plan"
            >
              ▤ תוכנית
            </button>
          )}
          <div className="absolute end-2 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-1" data-testid="workspace-controls">
            {!fullscreen.active && (
              <button
                className="btn h-8 w-8 justify-center px-0 text-base shadow-md"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                title={sidebarOpen ? 'הסתר את תפריט הקטלוג' : 'הצג את תפריט הקטלוג'}
                aria-label={sidebarOpen ? 'הסתר את תפריט הקטלוג' : 'הצג את תפריט הקטלוג'}
                data-testid="toggle-catalog"
              >
                {sidebarOpen ? '⇥' : '☰'}
              </button>
            )}
            <button
              className={`btn h-8 justify-center text-base shadow-md ${fullscreen.active ? 'px-3' : 'w-8 px-0'}`}
              onClick={fullscreen.toggle}
              title={fullscreen.active ? 'יציאה ממסך מלא (Esc)' : 'מסך מלא (F)'}
              aria-label={fullscreen.active ? 'יציאה ממסך מלא' : 'מסך מלא'}
              data-testid="toggle-fullscreen"
            >
              {fullscreen.active ? '🗗 יציאה' : '⛶'}
            </button>
          </div>
          <SelectionPanel />
        </main>
      </div>
      <Toasts />
    </div>
  )
}
