import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { useAppStore } from '../../store/useAppStore'
import type { Product } from '../../types'
import { OWNED_GROUPS } from '../../utils/ownedItems'
import { ProductCard } from './ProductCard'

// the household's own products never change while the app is open: look them up once
let cache: Promise<Map<string, Product>> | null = null

function loadOwned(): Promise<Map<string, Product>> {
  if (!cache) {
    const urls = OWNED_GROUPS.flatMap((g) => g.urls)
    cache = Promise.all(urls.map((u) => api.listProducts({ product_url: u, limit: 1 }).then((l) => l[0]).catch(() => undefined))).then(
      (found) => new Map(found.filter((p): p is Product => !!p).map((p) => [p.product_url, p])),
    )
    cache.catch(() => (cache = null))
  }
  return cache
}

/** Everything the household already owns, by room: drag it into the plan or press "add" to put another one down. */
export function HouseTab() {
  const [owned, setOwned] = useState<Map<string, Product> | null>(null)
  const placed = useAppStore((s) => s.placedItems)

  useEffect(() => {
    let alive = true
    void loadOwned().then((m) => alive && setOwned(m))
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="h-full min-h-0 space-y-4 overflow-y-auto p-3" data-testid="house-tab">
      <p className="text-xs text-slate-500">מה שכבר בבית: כבר ממוקם בדירה כברירת מחדל. אפשר לגרור פריט נוסף לתוכנית או להוסיף שוב.</p>
      {!owned && <p className="text-center text-sm text-slate-400">טוען…</p>}
      {owned &&
        OWNED_GROUPS.map((g) => {
          const products = g.urls.map((u) => owned.get(u)).filter((p): p is Product => !!p)
          if (!products.length) return null
          return (
            <section key={g.label} className="space-y-2">
              <h3 className="text-xs font-bold text-slate-600">{g.label}</h3>
              {products.map((p) => {
                const n = placed.filter((i) => i.productId === p.id).length
                return (
                  <div key={p.id} className="relative">
                    <ProductCard product={p} />
                    {n > 0 && (
                      <span className="absolute end-2 top-2 rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white" title="כמה כבר בדירה">
                        בדירה: {n}
                      </span>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
    </div>
  )
}
