import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { useAppStore } from '../../store/useAppStore'
import { CATEGORY_LABELS, CATEGORY_ORDER, COLOR_SWATCHES } from '../../utils/labels'
import { useCatalogPaging } from '../../hooks/useCatalog'
import { ProductCard } from './ProductCard'

export function CatalogTab() {
  const products = useAppStore((s) => s.products)
  const loading = useAppStore((s) => s.productsLoading)
  const filters = useAppStore((s) => s.catalogFilters)
  const setFilters = useAppStore((s) => s.setCatalogFilters)
  const hasMore = useCatalogPaging((s) => s.hasMore)
  const showMore = useCatalogPaging((s) => s.showMore)
  const [stores, setStores] = useState<string[]>([])
  // when the filters hide every match of the search, how many the search alone finds
  const [hiddenMatches, setHiddenMatches] = useState(0)
  const [showPanel, setShowPanel] = useState(false)

  useEffect(() => {
    api.listStores().then(setStores).catch(() => setStores([]))
  }, [])

  const narrowed =
    filters.category !== '' || filters.store !== '' || filters.color !== '' || filters.maxWidthCm !== '' || filters.maxPriceIls !== ''
  useEffect(() => {
    setHiddenMatches(0)
    if (loading || products.length > 0 || !narrowed || !filters.search.trim()) return
    let alive = true
    api
      .listProducts({ search: filters.search.trim(), limit: 101 })
      .then((list) => alive && setHiddenMatches(list.length))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [loading, products.length, narrowed, filters.search])

  const clearFilters = () =>
    setFilters({ category: '', store: '', color: '', maxWidthCm: '', maxPriceIls: '' })

  const colorLabel = COLOR_SWATCHES.find((c) => c.key === filters.color)?.label
  // active narrowing filters, shown as small removable tags while the panel is closed
  const active: { key: string; label: string; clear: () => void }[] = [
    filters.store && { key: 'store', label: filters.store, clear: () => setFilters({ store: '' }) },
    filters.color && { key: 'color', label: `צבע: ${colorLabel}`, clear: () => setFilters({ color: '' }) },
    filters.maxWidthCm && { key: 'w', label: `רוחב עד ${filters.maxWidthCm} ס"מ`, clear: () => setFilters({ maxWidthCm: '' }) },
    filters.maxPriceIls && { key: 'p', label: `עד ₪${filters.maxPriceIls}`, clear: () => setFilters({ maxPriceIls: '' }) },
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 border-b border-slate-200 px-3 py-2">
        <div className="flex gap-2">
          <input
            className="field min-w-0 flex-1"
            placeholder="חיפוש מוצר או חנות…"
            value={filters.search}
            onChange={(e) => setFilters({ search: e.target.value })}
            data-testid="catalog-search"
          />
          <button
            className={`btn shrink-0 ${showPanel || active.length ? 'btn-active' : ''}`}
            onClick={() => setShowPanel(!showPanel)}
            aria-expanded={showPanel}
            data-testid="catalog-filters-toggle"
            title="צבע, חנות, רוחב, מחיר ומיון"
          >
            סינון{active.length ? ` (${active.length})` : ''} {showPanel ? '▴' : '▾'}
          </button>
        </div>
        {/* categories: one scrollable line instead of four wrapped rows */}
        <div className="-mx-3 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:thin]" data-testid="catalog-categories">
          <button
            className={`chip shrink-0 ${filters.category === '' ? 'chip-active' : ''}`}
            onClick={() => setFilters({ category: '' })}
          >
            הכל
          </button>
          {CATEGORY_ORDER.map((c) => (
            <button
              key={c}
              className={`chip shrink-0 ${filters.category === c ? 'chip-active' : ''}`}
              onClick={() => setFilters({ category: filters.category === c ? '' : c })}
            >
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
        {showPanel && (
          <div className="space-y-2 rounded-md bg-slate-50 p-2" data-testid="catalog-filter-panel">
            <div className="flex flex-wrap items-center gap-1" data-testid="catalog-colors">
              <span className="label mb-0 me-1">צבע</span>
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c.key}
                  title={c.label}
                  aria-label={c.label}
                  aria-pressed={filters.color === c.key}
                  className={`h-5 w-5 rounded-full border ${
                    filters.color === c.key ? 'border-brand-600 ring-2 ring-brand-500 ring-offset-1' : 'border-slate-300'
                  }`}
                  style={{ background: c.swatch }}
                  onClick={() => setFilters({ color: filters.color === c.key ? '' : c.key })}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                className="field"
                value={filters.store}
                onChange={(e) => setFilters({ store: e.target.value })}
                data-testid="catalog-store"
                aria-label="חנות"
              >
                <option value="">כל החנויות</option>
                {stores.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                className="field"
                value={filters.sortBy}
                onChange={(e) => setFilters({ sortBy: e.target.value })}
                aria-label="מיון"
              >
                <option value="featured">מיון: מומלצים</option>
                <option value="updated">מיון: חדשים</option>
                <option value="price_asc">מיון: מחיר ↑</option>
                <option value="price_desc">מיון: מחיר ↓</option>
                <option value="width">מיון: רוחב</option>
                <option value="title">מיון: שם</option>
              </select>
              <input
                className="field ltr"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder='רוחב מקס׳ ס"מ'
                aria-label='רוחב מקסימלי בס"מ'
                value={filters.maxWidthCm}
                onChange={(e) => setFilters({ maxWidthCm: e.target.value })}
              />
              <input
                className="field ltr"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="מחיר מקס׳ ₪"
                aria-label="מחיר מקסימלי בשקלים"
                value={filters.maxPriceIls}
                onChange={(e) => setFilters({ maxPriceIls: e.target.value })}
              />
            </div>
            <div className="flex justify-between text-xs">
              <button className="text-slate-500 hover:underline" onClick={clearFilters}>
                נקה הכל
              </button>
              <button className="font-medium text-brand-600 hover:underline" onClick={() => setShowPanel(false)}>
                סגור ▴
              </button>
            </div>
          </div>
        )}
        {!showPanel && active.length > 0 && (
          <div className="flex flex-wrap gap-1" data-testid="catalog-active-filters">
            {active.map((f) => (
              <button key={f.key} className="chip !border-brand-100 !bg-brand-50 !text-brand-700" onClick={f.clear} title="הסר סינון">
                {f.label} ✕
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {loading && products.length === 0 && <p className="text-center text-sm text-slate-400">טוען…</p>}
        {!loading && products.length === 0 && (
          <div className="py-8 text-center text-sm text-slate-400">
            <p>לא נמצאו מוצרים התואמים לסינון</p>
            {hiddenMatches > 0 && (
              <button className="btn mt-3" onClick={clearFilters} data-testid="catalog-clear-filters">
                {hiddenMatches > 100 ? 'יותר מ-100' : hiddenMatches} תוצאות לחיפוש מוסתרות בגלל הסינון – נקה סינון
              </button>
            )}
          </div>
        )}
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
        {hasMore && (
          <button className="btn w-full" onClick={showMore} disabled={loading} data-testid="catalog-show-more">
            {loading ? 'טוען…' : 'הצג עוד'}
          </button>
        )}
      </div>
    </div>
  )
}
