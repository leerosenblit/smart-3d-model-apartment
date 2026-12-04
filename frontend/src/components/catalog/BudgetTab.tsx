import { useMemo, useState } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { CATEGORY_LABELS } from '../../utils/labels'
import { buildBom, bomToCsv, downloadCsv } from '../../utils/csv'
import type { BomLine } from '../../utils/csv'
import { formatDims, formatIls } from '../../utils/format'
import { ProductThumb } from './ProductCard'

function BomCard({ line: l }: { line: BomLine }) {
  const items = useAppStore((s) => s.placedItems)
  const setSelected = useAppStore((s) => s.setSelected)
  const setPurchased = useAppStore((s) => s.setProductsPurchased)
  const sample = items.find((i) => i.productId === l.productId)

  return (
    <div
      className={`rounded-lg border p-2.5 shadow-sm ${l.purchased ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200 bg-white'}`}
      data-testid={l.purchased ? 'bom-line-purchased' : 'bom-line'}
    >
      <div className="flex items-start gap-2">
        <ProductThumb productId={l.productId} imageUrl={sample?.imageUrl ?? ''} className="h-12 w-14" />
        <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <button
            className={`min-w-0 text-start text-sm font-semibold hover:text-brand-600 ${l.purchased ? 'text-slate-500 line-through' : 'text-slate-800'}`}
            onClick={() => sample && setSelected({ type: 'item', id: sample.id })}
            title="בחר פריט בתוכנית"
          >
            <span className="line-clamp-2">{l.title}</span>
          </button>
          <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">×{l.qty}</span>
        </div>
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">
        {l.storeName} · {CATEGORY_LABELS[l.category as keyof typeof CATEGORY_LABELS] ?? l.category}
      </div>
      <div className="ltr text-start text-[11px] text-slate-500">{formatDims(l.widthCm, l.depthCm, l.heightCm)}</div>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className="text-slate-500">
          {formatIls(l.unitPrice)} × {l.qty}
        </span>
        <span className="font-bold text-slate-800">{formatIls(l.subtotal)}</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        {l.productUrl && /^https?:/.test(l.productUrl) ? (
          <a href={l.productUrl} target="_blank" rel="noreferrer" className="text-xs text-brand-600 underline">
            לדף המוצר בחנות ↗
          </a>
        ) : (
          <span />
        )}
        <button
          className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
            l.purchased
              ? 'border-slate-300 text-slate-600 hover:bg-slate-100'
              : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
          }`}
          onClick={() => setPurchased([l.productId], !l.purchased)}
          data-testid="bom-toggle-purchased"
        >
          {l.purchased ? '↩ החזר לרשימה' : '✓ נקנה'}
        </button>
      </div>
    </div>
  )
}

export function BudgetTab() {
  const items = useAppStore((s) => s.placedItems)
  const name = useAppStore((s) => s.projectName)
  const markAll = useAppStore((s) => s.setProductsPurchased)
  const [showDone, setShowDone] = useState(false)

  const all = useMemo(() => buildBom(items), [items])
  const lines = all.filter((l) => !l.purchased)
  const done = all.filter((l) => l.purchased)
  const total = lines.reduce((s, l) => s + l.subtotal, 0)
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const doneTotal = done.reduce((s, l) => s + l.subtotal, 0)

  const exportCsv = () => {
    const safe = (name || 'roomcraft').replace(/[\\/:*?"<>|]+/g, '_')
    downloadCsv(`${safe}-shopping-list.csv`, bomToCsv(lines))
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {all.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-400">
            עדיין לא הוספתם פריטים לדירה.
            <br />
            גררו מוצרים מהקטלוג אל התוכנית.
          </p>
        )}
        {all.length > 0 && lines.length === 0 && (
          <p className="py-6 text-center text-sm text-emerald-600">הכול נקנה 🎉 אין מה להשלים.</p>
        )}
        {lines.map((l) => (
          <BomCard key={`${l.productId}:0`} line={l} />
        ))}
        {done.length > 0 && (
          <div className="pt-2">
            <button
              className="flex w-full items-center justify-between rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
              onClick={() => setShowDone((v) => !v)}
              data-testid="bom-done-toggle"
            >
              <span>
                {showDone ? '▾' : '◂'} נקנו ({done.reduce((s, l) => s + l.qty, 0)})
              </span>
              <span>{formatIls(doneTotal)}</span>
            </button>
            {showDone && (
              <div className="mt-2 space-y-2">
                {done.map((l) => (
                  <BomCard key={`${l.productId}:1`} line={l} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="border-t border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm text-slate-500">{count} פריטים להשלמה</span>
          <span className="text-xl font-extrabold text-brand-700" data-testid="budget-total">
            {formatIls(total)}
          </span>
        </div>
        <div className="flex gap-2">
          <button className="btn flex-1" disabled={!lines.length} onClick={exportCsv}>
            ⬇ ייצוא CSV
          </button>
          <button
            className="btn flex-1"
            disabled={!lines.length}
            onClick={() => markAll(lines.map((l) => l.productId), true)}
            data-testid="bom-mark-all"
          >
            ✓ סמן הכול כנקנה
          </button>
        </div>
      </div>
    </div>
  )
}
