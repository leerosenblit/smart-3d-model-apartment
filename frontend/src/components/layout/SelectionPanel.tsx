import { useMemo } from 'react'
import { useFloor } from '../../hooks/useFloor'
import { regenerateModel } from '../../hooks/useModelGeneration'
import { OPENING_DEFAULTS, useAppStore } from '../../store/useAppStore'
import { isBuiltInModel, paintOptionsFor } from '../../utils/customModels'
import { computeClearances, wallLength } from '../../utils/geometry'
import { PaintPanel } from './PaintPanel'
import { formatCm, formatDims, formatIls } from '../../utils/format'
import { FLOOR_MATERIALS, swatchUrl } from '../../utils/floorMaterials'
import { ROOM_KINDS, ROOM_KIND_ORDER } from '../../utils/roomKinds'
import type { FixtureKind, KitchenFinish, PlacedItem, RoomKind } from '../../types'
import { GREY_QUARTZ, isElectricPoint, isKitchenModule } from '../../utils/kitchenPieces'
import { hiddenPoints, pointsHiddenBy } from '../../utils/electric'
import { DECK_VARIANTS } from '../viewer3d/FixtureMeshExtra'
import { parseRoomKey, roomAt } from '../../utils/rooms'

const SIDE_LABELS = { front: 'קדמי', back: 'אחורי', left: 'שמאל', right: 'ימין' } as const

/** Fitted kitchen units can be repainted: the picked colour is used for their doors and drawer fronts. */
const TINTABLE = new Set<FixtureKind>(['kitchen_base', 'kitchen_drawers', 'kitchen_tower', 'kitchen_sink', 'kitchen_upper', 'wall_band', 'vanity'])
const DEFAULT_TINT: Partial<Record<FixtureKind, string>> = { wall_band: '#d4a24c' }

function Num({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  testId,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  testId?: string
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <input
        className="field ltr !w-[78px] !py-1"
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? Number(value.toFixed(1)) : 0}
        data-testid={testId}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v)) onChange(v)
        }}
      />
    </div>
  )
}

/** Several items picked with Ctrl/Cmd+click: act on all of them at once. */
function GroupPanel({ ids }: { ids: string[] }) {
  const items = useAppStore((s) => s.placedItems)
  const st = useAppStore.getState
  const group = items.filter((i) => ids.includes(i.id))
  const total = group.reduce((a, i) => a + (i.fixture ? 0 : i.priceIls), 0)
  const first = ids[ids.length - 1]
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-2">
      <div
        className="pointer-events-auto max-w-full space-y-2 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur"
        data-testid="group-panel"
      >
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-sm font-bold text-slate-800">{group.length} פריטים נבחרו</span>
          <span className="text-xs font-semibold text-brand-700">{formatIls(total)}</span>
          <span className="text-xs text-slate-500">Ctrl+קליק להוספה / הסרה · גררו פריט אחד כדי להזיז את כולם</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => st().rotateItem90(first)} data-testid="group-rotate">
            ⟳ סובב 90° יחד
          </button>
          <button className="btn" onClick={() => st().duplicateItem(first)} data-testid="group-duplicate">
            ⧉ שכפל
          </button>
          <button className="btn btn-danger" onClick={() => st().deleteSelected()} data-testid="group-delete">
            🗑 מחק {group.length}
          </button>
          <button className="btn" onClick={() => st().setSelected(null)}>
            בטל בחירה
          </button>
        </div>
      </div>
    </div>
  )
}

export function SelectionPanel() {
  const selected = useAppStore((s) => s.selected)
  const groupIds = useAppStore((s) => s.selectedItemIds)
  const walls = useAppStore((s) => s.walls)
  const openings = useAppStore((s) => s.openings)
  const items = useAppStore((s) => s.placedItems)
  const roomStyles = useAppStore((s) => s.roomStyles)
  const floor = useFloor()
  const st = useAppStore.getState

  const item = selected?.type === 'item' ? items.find((i) => i.id === selected.id) : undefined
  const wall = selected?.type === 'wall' ? walls.find((w) => w.id === selected.id) : undefined
  const opening = selected?.type === 'opening' ? openings.find((o) => o.id === selected.id) : undefined
  const clearances = useMemo(
    () => (item ? computeClearances(item, { walls, placedItems: items }) : []),
    [item, walls, items],
  )

  // electrical points this piece stands in front of / the piece standing in front of this point
  const covers = useMemo(() => (item && !isElectricPoint(item.fixture) ? pointsHiddenBy(item, items) : []), [item, items])
  const coveredBy = useMemo(() => (item && isElectricPoint(item.fixture) ? hiddenPoints(items).get(item.id) : undefined), [item, items])

  const resolvedRoom = (() => {
    if (!floor || selected?.type !== 'room') return undefined
    const p = parseRoomKey(selected.id)
    return floor.rooms[roomAt(floor.layout, p.x, p.y)]
  })()

  if (groupIds.length > 1) return <GroupPanel ids={groupIds} />
  if (!item && !wall && !opening && !resolvedRoom) return null

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-2">
    <div
      className="pointer-events-auto max-w-full rounded-xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur"
      data-testid="selection-panel"
    >
      {item && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-sm font-bold text-slate-800">{item.title}</span>
            <span className="ltr text-xs text-slate-500">{formatDims(item.widthCm, item.depthCm, item.heightCm)}</span>
            {item.fixture ? (
              <span className="text-xs font-semibold text-slate-500">תצוגה בלבד · לא למכירה</span>
            ) : (
              <span className="text-xs font-semibold text-brand-700">{formatIls(item.priceIls)}</span>
            )}
          </div>
          {(covers.length > 0 || coveredBy) && (
            <div className="rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-700" data-testid="hides-point">
              ⚡ {coveredBy ? `מוסתר ע"י ${coveredBy}` : `מסתיר ${covers.map((c) => c.title).join(', ')}`}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <button className="btn" onClick={() => st().rotateItem90(item.id)} data-testid="rotate90">
              ⟳ 90°
            </button>
            <div>
              <label className="label">זווית חופשית: {Math.round(item.rotationDeg)}°</label>
              <input
                type="range"
                min={0}
                max={359}
                value={Math.round(item.rotationDeg)}
                className="w-32"
                onChange={(e) => st().updateItem(item.id, { rotationDeg: Number(e.target.value) }, `rot:${item.id}`)}
                data-testid="angle-slider"
              />
            </div>
            {item.fixture && (
              <>
                <Num label='רוחב (ס"מ)' value={item.widthCm} min={5} onChange={(v) => st().updateItem(item.id, { widthCm: Math.max(5, v) }, `w:${item.id}`)} testId="fixture-width" />
                <Num label='עומק (ס"מ)' value={item.depthCm} min={1} onChange={(v) => st().updateItem(item.id, { depthCm: Math.max(1, v) }, `d:${item.id}`)} testId="fixture-depth" />
                <Num label='גובה (ס"מ)' value={item.heightCm} min={1} onChange={(v) => st().updateItem(item.id, { heightCm: Math.max(1, v) }, `h:${item.id}`)} testId="fixture-height" />
              </>
            )}
            {isKitchenModule(item.fixture) && <KitchenFinishControls item={item} />}
            <Num label='X (ס"מ)' value={item.xCm} onChange={(v) => st().updateItem(item.id, { xCm: v }, `x:${item.id}`)} />
            <Num label='Z (ס"מ)' value={item.zCm} onChange={(v) => st().updateItem(item.id, { zCm: v }, `z:${item.id}`)} />
            <Num
              label='גובה מהרצפה (ס"מ)'
              value={item.elevationCm ?? 0}
              min={0}
              max={300}
              onChange={(v) => st().updateItem(item.id, { elevationCm: Math.max(0, Math.min(300, v)) }, `elev:${item.id}`)}
              testId="item-elevation"
            />
            {item.fixture === 'balcony_floor' && (
              <div>
                <label className="label">ריצוף</label>
                <select
                  className="field !py-1"
                  value={item.tint ?? 'wood'}
                  onChange={(e) => st().updateItem(item.id, { tint: e.target.value }, `deck:${item.id}`)}
                  data-testid="deck-variant"
                >
                  {DECK_VARIANTS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {item.fixture && TINTABLE.has(item.fixture) && (
              <div>
                <label className="label">צבע דלתות</label>
                <input
                  type="color"
                  value={item.tint ?? DEFAULT_TINT[item.fixture] ?? '#f3f3f1'}
                  onChange={(e) => st().updateItem(item.id, { tint: e.target.value }, `tint:${item.id}`)}
                  data-testid="fixture-tint"
                />
              </div>
            )}
            {!isBuiltInModel(item) && (
              <button className="btn" onClick={() => void regenerateModel(item.productId)} title="צור מחדש את מודל התלת-ממד של המוצר" data-testid="regen-model">
                🔄 מודל חדש
              </button>
            )}
            <button className="btn" onClick={() => st().duplicateItem(item.id)} data-testid="duplicate">
              ⧉ שכפל
            </button>
            <button className="btn btn-danger" onClick={() => st().removeItem(item.id)} data-testid="delete-item">
              🗑 מחק
            </button>
          </div>
          {paintOptionsFor(item) && <PaintPanel item={item} options={paintOptionsFor(item)!} />}
          {clearances.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[11px]" data-testid="clearances">
              <span className="font-semibold text-slate-500">מרווחים:</span>
              {clearances.map((c) => (
                <span key={c.side} className="rounded bg-orange-50 px-1.5 py-0.5 font-medium text-orange-700">
                  {SIDE_LABELS[c.side]} {formatCm(c.cm, 0)} ס"מ ({c.target === 'wall' ? 'קיר' : 'פריט'})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {resolvedRoom && floor && (
        <div className="space-y-2" data-testid="room-panel">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="label">שם החדר</label>
              <input
                className="field !w-40 !py-1"
                value={roomStyles[resolvedRoom.styleIndex]?.name ?? resolvedRoom.name}
                onChange={(e) =>
                  st().upsertRoomStyle(
                    resolvedRoom.styleIndex,
                    { x: resolvedRoom.room.rep.x, y: resolvedRoom.room.rep.y, material: resolvedRoom.material, name: e.target.value, kind: resolvedRoom.kind },
                    `roomname:${resolvedRoom.room.id}`,
                  )
                }
                data-testid="room-name"
              />
            </div>
            <div>
              <label className="label">סוג החדר</label>
              <select
                className="field !w-36 !py-1"
                value={resolvedRoom.kind ?? 'room'}
                data-testid="room-kind"
                onChange={(e) => {
                  const kind = e.target.value as RoomKind
                  // changing the type also suggests that type's name and floor (both stay editable)
                  st().upsertRoomStyle(
                    resolvedRoom.styleIndex,
                    { x: resolvedRoom.room.rep.x, y: resolvedRoom.room.rep.y, kind, material: ROOM_KINDS[kind].material, name: ROOM_KINDS[kind].label },
                    `roomkind:${resolvedRoom.room.id}`,
                  )
                }}
              >
                {ROOM_KIND_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {ROOM_KINDS[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="pb-1 text-sm font-semibold text-slate-700">{resolvedRoom.areaM2.toFixed(1)} מ"ר</div>
            <button
              className="btn"
              onClick={() =>
                st().setAllRoomMaterials(
                  floor.rooms.map((r) => ({
                    x: r.room.rep.x,
                    y: r.room.rep.y,
                    name: r.styleIndex >= 0 ? roomStyles[r.styleIndex]?.name : undefined,
                  })),
                  resolvedRoom.material,
                )
              }
              title="החל את סוג הרצפה על כל החדרים"
            >
              החל על כל החדרים
            </button>
          </div>
          <div>
            <div className="label">רצפה</div>
            <div className="flex flex-wrap gap-2">
              {FLOOR_MATERIALS.map((m) => (
                <button
                  key={m.id}
                  onClick={() =>
                    st().upsertRoomStyle(
                      resolvedRoom.styleIndex,
                      {
                        x: resolvedRoom.room.rep.x,
                        y: resolvedRoom.room.rep.y,
                        material: m.id,
                        name: roomStyles[resolvedRoom.styleIndex]?.name,
                        kind: resolvedRoom.kind,
                      },
                      `roommat:${resolvedRoom.room.id}`,
                    )
                  }
                  className={`flex w-[74px] flex-col items-center gap-1 rounded-lg border p-1 text-[11px] ${
                    resolvedRoom.material === m.id ? 'border-brand-600 bg-brand-50 font-bold text-brand-700' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                  data-testid={`floor-${m.id}`}
                >
                  <img src={swatchUrl(m.id)} alt="" className="h-10 w-10 rounded object-cover" />
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {wall && wall.virtual && (
        <div className="flex flex-wrap items-end gap-2">
          <span className="pb-1 text-sm font-bold text-slate-800">┆ קו חלוקה · {formatCm(wallLength(wall), 0)} ס"מ</span>
          <span className="pb-1 text-xs text-slate-500">מפריד בין חדרים בלבד — לא נבנה בתלת־ממד ולא חוסם מעבר</span>
          <button className="btn" onClick={() => st().updateWall(wall.id, { virtual: false, thicknessCm: 10 })} data-testid="divider-to-wall">
            ▭ הפוך לקיר
          </button>
          <button className="btn btn-danger" onClick={() => st().removeWall(wall.id)}>
            🗑 מחק קו
          </button>
        </div>
      )}

      {wall && !wall.virtual && (
        <div className="flex flex-wrap items-end gap-2">
          <span className="pb-1 text-sm font-bold text-slate-800">קיר · {formatCm(wallLength(wall), 0)} ס"מ</span>
          <Num
            label='עובי (ס"מ)'
            value={wall.thicknessCm}
            min={5}
            max={80}
            onChange={(v) => st().updateWall(wall.id, { thicknessCm: Math.max(5, v) })}
            testId="wall-thickness"
          />
          <button
            className="btn"
            title="השאר רק כגבול בין חדרים (חלל פתוח), בלי קיר בפועל"
            onClick={() => st().updateWall(wall.id, { virtual: true })}
            data-testid="wall-to-divider"
          >
            ┆ הפוך לקו חלוקה
          </button>
          <button className="btn btn-danger" onClick={() => st().removeWall(wall.id)}>
            🗑 מחק קיר
          </button>
        </div>
      )}

      {opening && (
        <div className="flex flex-wrap items-end gap-2">
          <span className="pb-1 text-sm font-bold text-slate-800">{opening.kind === 'door' ? '🚪 דלת' : opening.kind === 'passage' ? '🔨 שבירת קיר' : '🪟 חלון'}</span>
          <Num label='רוחב (ס"מ)' value={opening.widthCm} min={20} onChange={(v) => st().updateOpening(opening.id, { widthCm: Math.max(20, v) })} testId="opening-width" />
          {opening.kind !== 'passage' && (
            <>
              <Num label='גובה (ס"מ)' value={opening.heightCm} min={20} onChange={(v) => st().updateOpening(opening.id, { heightCm: Math.max(20, v) })} testId="opening-height" />
              <Num label='סף תחתון (ס"מ)' value={opening.sillCm} min={0} onChange={(v) => st().updateOpening(opening.id, { sillCm: Math.max(0, v) })} testId="opening-sill" />
            </>
          )}
          <Num label='מיקום לאורך הקיר' value={opening.offsetCm} min={0} onChange={(v) => st().updateOpening(opening.id, { offsetCm: Math.max(0, v) })} />
          {opening.kind !== 'passage' && (
            <div className="flex gap-1 pb-0.5">
              {[0, 30, 110].map((s) => (
                <button key={s} className={`chip ${opening.sillCm === s ? 'chip-active' : ''}`} onClick={() => st().updateOpening(opening.id, { sillCm: s })}>
                  סף {s}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-1 pb-0.5" data-testid="opening-kind">
            {(['door', 'window', 'passage'] as const).map((k) => (
              <button
                key={k}
                className={`chip ${opening.kind === k ? 'chip-active' : ''}`}
                onClick={() =>
                  opening.kind !== k &&
                  st().updateOpening(opening.id, { kind: k, heightCm: OPENING_DEFAULTS[k].heightCm, sillCm: OPENING_DEFAULTS[k].sillCm })
                }
              >
                {k === 'door' ? 'דלת' : k === 'window' ? 'חלון' : 'שבירת קיר'}
              </button>
            ))}
          </div>
          <button className="btn btn-danger" onClick={() => st().removeOpening(opening.id)}>
            🗑 מחק
          </button>
        </div>
      )}
    </div>
    </div>
  )
}

const WORKTOPS: { c: string; label: string }[] = [
  { c: '#eee8da', label: 'קוורץ שמנת' },
  { c: GREY_QUARTZ, label: 'קוורץ אפור' },
  { c: '#f4f4f2', label: 'לבן' },
  { c: '#2b2c2f', label: 'שחור' },
  { c: '#a77b4f', label: 'עץ' },
]
const FRONTS: { c: string; label: string }[] = [
  { c: '#f3f3f1', label: 'לבן' },
  { c: '#c9c5bd', label: 'גריז׳' },
  { c: '#8a9096', label: 'אפור' },
  { c: '#2f3d4f', label: 'כחול כהה' },
]

/** Worktop / fronts / handles / sink / tiles of a fitted-kitchen module, with "apply to the whole kitchen". */
function KitchenFinishControls({ item }: { item: PlacedItem }) {
  const f = item.finish ?? {}
  const set = (patch: KitchenFinish) => useAppStore.getState().updateItem(item.id, { finish: { ...f, ...patch } })
  const swatch = (c: string, label: string, on: boolean, onClick: () => void) => (
    <button
      key={c}
      title={label}
      onClick={onClick}
      className={`h-6 w-6 rounded-full border ${on ? 'ring-2 ring-brand-500 ring-offset-1' : 'border-slate-300'}`}
      style={{ background: c }}
    />
  )
  return (
    <div className="flex basis-full flex-wrap items-center gap-3 pt-1 text-xs" data-testid="kitchen-finish">
      <span className="flex items-center gap-1">
        משטח {WORKTOPS.map((w) => swatch(w.c, w.label, (f.worktop ?? '#eee8da') === w.c, () => set({ worktop: w.c })))}
      </span>
      <span className="flex items-center gap-1">
        חזיתות{' '}
        {FRONTS.map((w) =>
          swatch(w.c, w.label, (item.tint ?? '#f3f3f1') === w.c, () => useAppStore.getState().updateItem(item.id, { tint: w.c })),
        )}
      </span>
      <label className="flex items-center gap-1">
        ידיות
        <select className="field !w-auto !py-0.5" value={f.handles ?? 'horizontal'} onChange={(e) => set({ handles: e.target.value as KitchenFinish['handles'] })}>
          <option value="horizontal">פס קצר אופקי</option>
          <option value="vertical">פס ארוך אנכי</option>
          <option value="none">ללא (לחיצה)</option>
        </select>
      </label>
      {item.fixture === 'kitchen_sink' && (
        <label className="flex items-center gap-1">
          כיור
          <select className="field !w-auto !py-0.5" value={f.sink ?? 'composite'} onChange={(e) => set({ sink: e.target.value as KitchenFinish['sink'] })}>
            <option value="composite">גרניט שמנת</option>
            <option value="steel">נירוסטה</option>
          </select>
        </label>
      )}
      {item.fixture === 'kitchen_splash' && (
        <label className="flex items-center gap-1">
          אריחים
          <select className="field !w-auto !py-0.5" value={f.splash ?? 'subway'} onChange={(e) => set({ splash: e.target.value as KitchenFinish['splash'] })}>
            <option value="subway">סאבוויי 15×7.5</option>
            <option value="large">גדולים 60×30</option>
          </select>
        </label>
      )}
      <button
        className="btn !py-0.5 text-xs"
        title="אותו משטח, ידיות, אריחים וצבע חזיתות לכל יחידות המטבח"
        onClick={() => useAppStore.getState().setKitchenFinish({ worktop: f.worktop, handles: f.handles, splash: f.splash, sink: f.sink }, item.tint)}
        data-testid="apply-kitchen-finish"
      >
        החל על כל המטבח
      </button>
    </div>
  )
}
