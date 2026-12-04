import { useAppStore } from '../../store/useAppStore'
import type { PaintSettings, PlacedItem } from '../../types'
import { DEFAULT_PAINT, HARDWARE_FINISHES, PAINT_PRESETS } from '../../utils/customModels'

const HEX = /^#[0-9a-fA-F]{6}$/

/** Live repaint controls for the vintage glass cabinet: presets, custom colour, two-tone and hardware finish. */
export function PaintPanel({ item }: { item: PlacedItem }) {
  const paint: PaintSettings = item.paint ?? DEFAULT_PAINT
  const set = (patch: Partial<PaintSettings>) =>
    useAppStore.getState().updateItem(item.id, { paint: { ...paint, ...patch } }, `paint:${item.id}`)
  const custom = paint.color ?? '#9aab8c'

  return (
    <div className="space-y-2 border-t border-slate-200 pt-2" data-testid="paint-panel">
      <div className="label">צבע הארונית</div>
      <div className="flex flex-wrap gap-1.5">
        {PAINT_PRESETS.map((p) => {
          const active = p.color === paint.color
          return (
            <button
              key={p.name}
              onClick={() => set({ color: p.color })}
              title={p.name}
              className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-[11px] ${
                active ? 'border-brand-600 bg-brand-50 font-bold text-brand-700' : 'border-slate-200 hover:bg-slate-50'
              }`}
              data-testid={`paint-${p.color ?? 'oak'}`}
            >
              <span
                className="h-4 w-4 rounded-full border border-slate-300"
                style={{ background: p.color ?? 'linear-gradient(135deg,#8a5a2b,#5b3416)' }}
              />
              {p.name}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          צבע מותאם
          <input
            type="color"
            value={custom}
            onChange={(e) => set({ color: e.target.value })}
            className="h-7 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0"
            data-testid="paint-picker"
          />
        </label>
        <input
          className="field ltr !w-[92px] !py-1"
          placeholder="#RRGGBB"
          maxLength={7}
          defaultValue={paint.color ?? ''}
          key={paint.color ?? 'oak'}
          onChange={(e) => {
            const v = e.target.value.trim()
            if (HEX.test(v)) set({ color: v.toLowerCase() })
          }}
          data-testid="paint-hex"
        />
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={paint.twoTone}
            disabled={paint.color === null}
            onChange={(e) => set({ twoTone: e.target.checked })}
            data-testid="paint-twotone"
          />
          שני גוונים (משטח עליון בעץ טבעי)
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          גימור פרזול
          <select
            className="field !w-28 !py-1"
            value={paint.hardware}
            onChange={(e) => set({ hardware: e.target.value as PaintSettings['hardware'] })}
            data-testid="paint-hardware"
          >
            {(Object.keys(HARDWARE_FINISHES) as (keyof typeof HARDWARE_FINISHES)[]).map((k) => (
              <option key={k} value={k}>
                {HARDWARE_FINISHES[k].name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" onClick={() => set({ color: null, twoTone: false, hardware: 'brass' })} data-testid="paint-reset">
          ↺ חזרה לאלון מקורי
        </button>
      </div>
    </div>
  )
}
