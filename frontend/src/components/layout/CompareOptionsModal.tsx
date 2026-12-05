import { useMemo } from 'react'
import type { OptionScene } from '../../utils/optionCompare'
import { compareOptions } from '../../utils/optionCompare'
import { formatIls } from '../../utils/format'
import { CATEGORY_LABELS } from '../../utils/labels'
import { optionLabel, optionNumber } from '../../utils/projectOptions'

/** The saved options of the plan side by side: totals, what is left to buy, spend per category and what differs. */
export function CompareOptionsModal({
  options,
  activeId,
  onOpen,
  onClose,
}: {
  options: OptionScene[]
  activeId: number | null
  onOpen: (id: number) => void
  onClose: () => void
}) {
  const c = useMemo(() => compareOptions(options), [options])
  const cheapest = Math.min(...c.totals.map((t) => t.total))
  const cell = 'px-2 py-1 text-center tabular-nums'
  const money = (v: number) => (v ? formatIls(v) : '—')
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={onClose} data-testid="compare-modal">
      <div className="max-h-[85vh] w-full max-w-4xl overflow-auto rounded-2xl bg-white p-4 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">⚖ השוואת אפשרויות</h2>
          <button className="btn" onClick={onClose}>
            ✕ סגור
          </button>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200">
              <th />
              {options.map((o) => (
                <th key={o.id} className={`px-2 pb-2 align-bottom ${o.id === activeId ? 'text-brand-700' : 'text-slate-700'}`}>
                  <div className="text-[11px] font-normal text-slate-400">אפשרות {optionNumber(o.name)}</div>
                  <div className="font-bold">{optionLabel(o.name) || (optionNumber(o.name) === 1 ? 'מקור' : '')}</div>
                  {o.id === activeId ? (
                    <span className="text-[11px] font-normal">פעילה</span>
                  ) : (
                    <button className="mt-0.5 text-[11px] font-normal text-brand-600 underline" onClick={() => onOpen(o.id)}>
                      פתח
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100 font-bold">
              <td className="py-1 text-slate-700">סה"כ</td>
              {c.totals.map((t, i) => (
                <td key={i} className={`${cell} ${t.total === cheapest && options.length > 1 ? 'text-emerald-700' : ''}`} data-testid="compare-total">
                  {formatIls(t.total)}
                </td>
              ))}
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1 text-slate-600">נשאר לקנות</td>
              {c.totals.map((t, i) => (
                <td key={i} className={cell}>
                  {formatIls(t.remaining)}
                </td>
              ))}
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 text-slate-600">פריטים</td>
              {c.totals.map((t, i) => (
                <td key={i} className={cell}>
                  {t.count}
                </td>
              ))}
            </tr>
            <tr>
              <td colSpan={options.length + 1} className="pb-1 pt-3 text-xs font-bold text-slate-500">
                לפי קטגוריה
              </td>
            </tr>
            {c.categories.map((r) => (
              <tr key={r.category} className="border-b border-slate-100">
                <td className="py-1 text-slate-600">{CATEGORY_LABELS[r.category as keyof typeof CATEGORY_LABELS] ?? r.category}</td>
                {r.amounts.map((a, i) => (
                  <td key={i} className={`${cell} ${r.amounts.some((x) => x !== r.amounts[0]) ? 'font-semibold' : 'text-slate-500'}`}>
                    {money(a)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td colSpan={options.length + 1} className="pb-1 pt-3 text-xs font-bold text-slate-500">
                מה שונה ({c.differences.length} מוצרים · {c.sharedCount} זהים בכל האפשרויות)
              </td>
            </tr>
            {c.differences.map((r) => (
              <tr key={r.productId} className="border-b border-slate-100" data-testid="compare-diff">
                <td className="max-w-xs truncate py-1 text-slate-700" title={r.title}>
                  {r.title} <span className="text-[11px] text-slate-400">{formatIls(r.unitPrice)}</span>
                </td>
                {r.qty.map((q, i) => (
                  <td key={i} className={cell}>
                    {q ? `×${q}` : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
