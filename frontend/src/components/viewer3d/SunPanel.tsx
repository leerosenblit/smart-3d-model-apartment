import { useEffect, useState } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { compassName, formatHour, israelLocalToUtc, sunPosition } from '../../utils/sun'

const year = new Date().getFullYear()
const PRESETS = [
  { label: 'היום', date: () => new Date().toISOString().slice(0, 10) },
  { label: '21 ביוני', date: () => `${year}-06-21` },
  { label: '21 במרץ', date: () => `${year}-03-21` },
  { label: '21 בדצמבר', date: () => `${year}-12-21` },
]

/** Sun simulation controls over the 3D view: date, clock hour (with a day-long animation), and where north is. */
export function SunPanel() {
  const sun = useAppStore((s) => s.sun)
  const setSun = useAppStore((s) => s.setSun)
  const north = useAppStore((s) => s.northDeg)
  const setNorth = useAppStore((s) => s.setNorthDeg)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      const h = useAppStore.getState().sun.hour + 0.1
      useAppStore.getState().setSun({ hour: h > 20 ? 5 : h })
    }, 120)
    return () => clearInterval(t)
  }, [playing])

  const pos = sunPosition(israelLocalToUtc(sun.date, sun.hour))
  return (
    <div className="w-72 rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-xl backdrop-blur" data-testid="sun-panel">
      <div className="mb-2 flex flex-wrap gap-1">
        {PRESETS.map((p) => (
          <button key={p.label} className={`btn !px-2 !py-0.5 ${sun.date === p.date() ? 'btn-active' : ''}`} onClick={() => setSun({ date: p.date() })}>
            {p.label}
          </button>
        ))}
        <input type="date" className="field ltr !w-32 !py-0.5" value={sun.date} onChange={(e) => e.target.value && setSun({ date: e.target.value })} data-testid="sun-date" />
      </div>
      <div className="flex items-center gap-2">
        <button className="btn !px-2 !py-0.5" onClick={() => setPlaying((v) => !v)} title="הרצת יום שלם" data-testid="sun-play">
          {playing ? '⏸' : '▶'}
        </button>
        <input
          type="range"
          min={5}
          max={20}
          step={0.25}
          value={sun.hour}
          className="flex-1"
          onChange={(e) => setSun({ hour: Number(e.target.value) })}
          data-testid="sun-hour"
        />
        <span className="ltr w-11 text-end font-bold tabular-nums">{formatHour(sun.hour)}</span>
      </div>
      <div className="mt-1.5 text-slate-600" data-testid="sun-readout">
        {pos.elevation > 0 ? (
          <>
            השמש מ{compassName(pos.azimuth)} ({Math.round(pos.azimuth)}°), בגובה {Math.round(pos.elevation)}° מעל האופק
          </>
        ) : (
          <>השמש מתחת לאופק</>
        )}
      </div>
      <div className="mt-2 flex items-center gap-2 border-t border-slate-200 pt-2">
        <svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden>
          <circle r="12" fill="#fff" stroke="#94a3b8" />
          <g transform={`rotate(${north})`}>
            <path d="M 0 -10 L 4 3 L 0 0 L -4 3 Z" fill="#dc2626" />
          </g>
        </svg>
        <label className="flex items-center gap-1">
          צפון בתוכנית
          <input
            type="number"
            className="field ltr !w-16 !py-0.5"
            value={north}
            onChange={(e) => setNorth(Number(e.target.value) || 0)}
            data-testid="north-deg"
          />
          ° בכיוון השעון מלמעלה
        </label>
      </div>
      <div className="mt-1 text-[10px] text-slate-400">את כיוון הצפון לוקחים מחץ הצפון בתוכנית המכר. באר יעקב, שעון ישראל.</div>
    </div>
  )
}
