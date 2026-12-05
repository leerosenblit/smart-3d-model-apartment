import { useAppStore } from '../../store/useAppStore'
import type { PaintSettings, PlacedItem } from '../../types'
import { HARDWARE_FINISHES } from '../../utils/customModels'
import type { PaintOptions } from '../../utils/customModels'

const HEX = /^#[0-9a-fA-F]{6}$/

/** Live repaint controls for a repaintable piece: presets, custom colour, its extra choices and hardware finish. */
export function PaintPanel({ item, options }: { item: PlacedItem; options: PaintOptions }) {
  const paint: PaintSettings = { ...options.defaults, ...item.paint }
  const set = (patch: Partial<PaintSettings>) =>
    useAppStore.getState().updateItem(item.id, { paint: { ...paint, ...patch } }, `paint:${item.id}`)
  const custom = paint.color ?? '#9aab8c'

  return (
    <div className="space-y-2 border-t border-slate-200 pt-2" data-testid="paint-panel">
      <div className="label">{options.heading}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.presets.map((p) => {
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
              <span className="h-4 w-4 rounded-full border border-slate-300" style={{ background: p.color ?? options.originalSwatch }} />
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
        {options.toggles.map((t) => (
          <label key={t.key} className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={!!paint[t.key]}
              disabled={paint.color === null}
              onChange={(e) => set({ [t.key]: e.target.checked })}
              data-testid="paint-twotone"
            />
            {t.label}
          </label>
        ))}
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          גימור פרזול
          <select
            className="field !w-28 !py-1"
            value={paint.hardware}
            onChange={(e) => set({ hardware: e.target.value as PaintSettings['hardware'] })}
            data-testid="paint-hardware"
          >
            {options.hardware.map((k) => (
              <option key={k} value={k}>
                {HARDWARE_FINISHES[k].name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" onClick={() => set({ ...options.defaults })} data-testid="paint-reset">
          {options.resetLabel}
        </button>
      </div>
      {options.fronts && (
        <div className="space-y-1.5" data-testid="paint-fronts">
          <div className="label">{options.fronts.heading}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {options.fronts.presets.map((p) => {
              const active = p.color === (paint.frontColor ?? null)
              return (
                <button
                  key={p.name}
                  onClick={() => set({ frontColor: p.color })}
                  title={p.name}
                  className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-[11px] ${
                    active ? 'border-brand-600 bg-brand-50 font-bold text-brand-700' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                  data-testid={`paint-front-${p.color ?? 'original'}`}
                >
                  <span className="h-4 w-4 rounded-full border border-slate-300" style={{ background: p.color ?? options.fronts!.originalSwatch }} />
                  {p.name}
                </button>
              )
            })}
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              צבע מותאם
              <input
                type="color"
                value={paint.frontColor ?? '#f3f3f1'}
                onChange={(e) => set({ frontColor: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0"
                data-testid="paint-front-picker"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
