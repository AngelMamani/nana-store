import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import {
  totalProductInteractions,
  type AnalyticsSnapshot,
  type DailyAnalytics,
  type ShareNetwork,
} from "../../domain/analytics/entities.ts"
import { container } from "../../infrastructure/composition/container.ts"
import { useCatalog } from "../catalog/catalog-context.ts"
import { ShareMenu } from "../components/ShareMenu.tsx"

type PeriodFilter = "today" | "7d" | "30d" | "all"
type SortMode = "total" | "views" | "cart" | "whatsapp" | "chat"

const PERIODS: { id: PeriodFilter; label: string }[] = [
  { id: "today", label: "Hoy" },
  { id: "7d", label: "7 días" },
  { id: "30d", label: "30 días" },
  { id: "all", label: "Histórico" },
]

const SORTS: { id: SortMode; label: string }[] = [
  { id: "total", label: "Más consultados (total)" },
  { id: "views", label: "Más vistos" },
  { id: "cart", label: "Más al carrito" },
  { id: "whatsapp", label: "Más WhatsApp" },
  { id: "chat", label: "Más en Botcito" },
]

const NETWORK_LABELS: Record<ShareNetwork, string> = {
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  telegram: "Telegram",
  x: "X (Twitter)",
  copy: "Enlace copiado",
  native: "Compartir móvil",
}

function localDateKey(daysAgo = 0): string {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function shortDateLabel(dateStr: string): string {
  const [, month, day] = dateStr.split("-")
  return day && month ? `${day}/${month}` : dateStr
}

export function AdminAnalyticsPage() {
  useCatalog()
  const store = container.getStore()
  const categories = container.listCategories()
  const catalogProducts = container.listProducts()
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot>({ daily: [], products: [] })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState("")
  const [period, setPeriod] = useState<PeriodFilter>("7d")
  const [sort, setSort] = useState<SortMode>("total")
  const [query, setQuery] = useState("")

  useEffect(() => {
    const stop = container.analytics.subscribe(
      (data) => {
        setSnapshot(data)
        setLoading(false)
        setErrorMsg("")
      },
      (err) => {
        setLoading(false)
        setErrorMsg(
          err.message.includes("permission")
            ? "Falta publicar las reglas de Firestore (analytics_daily y analytics_products) para ver las analíticas en vivo."
            : "No se pudieron cargar las analíticas desde Firestore.",
        )
      },
    )
    return stop
  }, [])

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat.name])),
    [categories],
  )
  const productMap = useMemo(
    () => new Map(catalogProducts.map((item) => [item.id, item])),
    [catalogProducts],
  )

  const filteredDaily = useMemo(() => {
    if (period === "all") return snapshot.daily
    const today = localDateKey(0)
    if (period === "today") {
      return snapshot.daily.filter((row) => row.date === today)
    }
    const cutoff = localDateKey(period === "7d" ? 6 : 29)
    return snapshot.daily.filter((row) => row.date >= cutoff)
  }, [snapshot.daily, period])

  const totals = useMemo(() => {
    return filteredDaily.reduce(
      (acc, row) => {
        acc.uniqueVisitors += row.uniqueVisitors
        acc.pageViews += row.pageViews
        acc.productViews += row.productViews
        acc.cartAdds += row.cartAdds
        acc.whatsappClicks += row.whatsappClicks
        acc.chatbotOpens += row.chatbotOpens
        acc.chatbotQueries += row.chatbotQueries
        acc.shares += row.shares
        for (const [network, count] of Object.entries(row.shareByNetwork)) {
          const key = network as ShareNetwork
          acc.shareByNetwork[key] = (acc.shareByNetwork[key] ?? 0) + (count ?? 0)
        }
        return acc
      },
      {
        uniqueVisitors: 0,
        pageViews: 0,
        productViews: 0,
        cartAdds: 0,
        whatsappClicks: 0,
        chatbotOpens: 0,
        chatbotQueries: 0,
        shares: 0,
        shareByNetwork: {} as Partial<Record<ShareNetwork, number>>,
      },
    )
  }, [filteredDaily])

  const chartDays = useMemo(() => {
    const byDate = new Map<string, DailyAnalytics>(
      snapshot.daily.map((row) => [row.date, row]),
    )
    const count = period === "today" ? 1 : period === "30d" ? 14 : 7
    const rows: DailyAnalytics[] = []
    for (let i = count - 1; i >= 0; i -= 1) {
      const date = localDateKey(i)
      rows.push(
        byDate.get(date) ?? {
          date,
          uniqueVisitors: 0,
          pageViews: 0,
          productViews: 0,
          cartAdds: 0,
          whatsappClicks: 0,
          chatbotOpens: 0,
          chatbotQueries: 0,
          shares: 0,
          shareByNetwork: {},
        },
      )
    }
    return rows
  }, [snapshot.daily, period])

  const maxChartValue = useMemo(
    () => Math.max(1, ...chartDays.map((d) => Math.max(d.uniqueVisitors, d.productViews, d.pageViews))),
    [chartDays],
  )

  const rankedProducts = useMemo(() => {
    const term = query.trim().toLowerCase()
    const items = snapshot.products
      .map((item) => {
        const live = productMap.get(item.productId)
        return {
          ...item,
          name: live?.name ?? item.name,
          image: live?.image ?? item.image,
          categoryId: live?.categoryId ?? item.categoryId,
          total: totalProductInteractions(item),
        }
      })
      .filter((item) => (!term ? true : item.name.toLowerCase().includes(term)))

    items.sort((a, b) => {
      if (sort === "views") return b.views - a.views || b.total - a.total
      if (sort === "cart") return b.cartAdds - a.cartAdds || b.total - a.total
      if (sort === "whatsapp") return b.whatsappClicks - a.whatsappClicks || b.total - a.total
      if (sort === "chat") return b.chatClicks - a.chatClicks || b.total - a.total
      return b.total - a.total || b.views - a.views
    })
    return items
  }, [snapshot.products, productMap, query, sort])

  const maxProductTotal = Math.max(1, rankedProducts[0]?.total ?? 1)
  const shareEntries = (Object.entries(totals.shareByNetwork) as [ShareNetwork, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])

  const storeOrigin = typeof window !== "undefined" ? window.location.origin : "https://nana-store-two.vercel.app"

  return (
    <div className="admin-screen admin-analytics">
      <header className="admin-head">
        <div>
          <p className="admin-kicker">Métricas en tiempo real</p>
          <h1>Visitas e interacciones</h1>
          <p className="admin-head__sub">
            Personas que visitan {store.name}, productos más consultados, uso de Botcito y enlaces compartidos.
          </p>
        </div>
        <div className="admin-analytics__head-actions">
          <ShareMenu
            variant="pill"
            label="Compartir tienda"
            title={`${store.name} · Tienda oficial`}
            url={storeOrigin}
          />
          <div className="admin-analytics__periods" role="group" aria-label="Período">
            {PERIODS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={period === item.id ? "is-active" : ""}
                onClick={() => setPeriod(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {errorMsg ? <div className="admin-analytics__alert">{errorMsg}</div> : null}

      <section className="admin-home-stats" aria-label="Resumen de visitas">
        <article className="admin-home-stat is-pink">
          <span>Visitantes</span>
          <strong>{totals.uniqueVisitors}</strong>
          <em>personas en el período</em>
        </article>
        <article className="admin-home-stat is-violet">
          <span>Vistas de página</span>
          <strong>{totals.pageViews}</strong>
          <em>navegaciones totales</em>
        </article>
        <article className="admin-home-stat is-gold">
          <span>Productos vistos</span>
          <strong>{totals.productViews}</strong>
          <em>aperturas de detalle</em>
        </article>
        <article className="admin-home-stat is-mint">
          <span>Interacciones</span>
          <strong>{totals.cartAdds + totals.whatsappClicks + totals.chatbotQueries}</strong>
          <em>{totals.cartAdds} carrito · {totals.whatsappClicks} WA · {totals.chatbotQueries} bot</em>
        </article>
        <article className="admin-home-stat is-coral">
          <span>Compartidos</span>
          <strong>{totals.shares}</strong>
          <em>enlaces enviados en redes</em>
        </article>
      </section>

      <div className="admin-analytics__split">
        <section className="admin-home-panel">
          <header>
            <div>
              <p className="admin-kicker">Tendencia diaria</p>
              <h2>Visitas vs. vistas de productos</h2>
            </div>
            <span className="admin-analytics__legend">
              <i className="is-visitors" /> Visitantes
              <i className="is-views" /> Productos vistos
            </span>
          </header>
          <div className="admin-analytics__chart-wrap">
            <div className="admin-analytics__chart">
              {chartDays.map((day) => {
                const visitorHeight = Math.round((day.uniqueVisitors / maxChartValue) * 100)
                const viewHeight = Math.round((day.productViews / maxChartValue) * 100)
                return (
                  <div key={day.date} className="admin-analytics__bar-col" title={`${day.date}: ${day.uniqueVisitors} visitantes, ${day.productViews} vistas de producto`}>
                    <div className="admin-analytics__bars">
                      <div className="admin-analytics__bar is-visitors" style={{ height: `${Math.max(4, visitorHeight)}%` }}>
                        {day.uniqueVisitors > 0 ? <span>{day.uniqueVisitors}</span> : null}
                      </div>
                      <div className="admin-analytics__bar is-views" style={{ height: `${Math.max(4, viewHeight)}%` }}>
                        {day.productViews > 0 ? <span>{day.productViews}</span> : null}
                      </div>
                    </div>
                    <small>{shortDateLabel(day.date)}</small>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section className="admin-home-panel">
          <header>
            <div>
              <p className="admin-kicker">Canales e interacción</p>
              <h2>Botcito y Redes Sociales</h2>
            </div>
          </header>
          <div className="admin-analytics__channels">
            <div className="admin-analytics__channel-box">
              <span>Aperturas de Botcito</span>
              <strong>{totals.chatbotOpens}</strong>
            </div>
            <div className="admin-analytics__channel-box">
              <span>Preguntas a Botcito</span>
              <strong>{totals.chatbotQueries}</strong>
            </div>
            <div className="admin-analytics__channel-box">
              <span>Clics a WhatsApp</span>
              <strong>{totals.whatsappClicks}</strong>
            </div>
            <div className="admin-analytics__channel-box">
              <span>Añadidos al carrito</span>
              <strong>{totals.cartAdds}</strong>
            </div>
          </div>

          <div className="admin-analytics__shares">
            <h3>Compartido por red social</h3>
            {shareEntries.length === 0 ? (
              <p className="admin-home-empty">Aún no hay registros de enlaces compartidos en este período.</p>
            ) : (
              <ul>
                {shareEntries.map(([network, count]) => (
                  <li key={network}>
                    <span>{NETWORK_LABELS[network] ?? network}</span>
                    <strong>{count}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section className="admin-home-panel admin-analytics__products">
        <header className="admin-analytics__products-head">
          <div>
            <p className="admin-kicker">Ranking histórico por producto</p>
            <h2>Productos más vistos y consultados</h2>
          </div>
          <div className="admin-analytics__filters">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar producto…"
              aria-label="Buscar producto en analíticas"
            />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
              aria-label="Ordenar productos"
            >
              {SORTS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </header>

        {loading ? (
          <p className="admin-home-empty">Cargando métricas…</p>
        ) : rankedProducts.length === 0 ? (
          <p className="admin-home-empty">
            Todavía no hay interacciones registradas. Cuando los clientes abran productos, los añadan al carrito o los consulten en Botcito/WhatsApp aparecerán aquí.
          </p>
        ) : (
          <div className="admin-analytics__table-wrap">
            <table className="admin-analytics__table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Producto</th>
                  <th>Vistas</th>
                  <th>Carrito</th>
                  <th>WhatsApp</th>
                  <th>Botcito</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {rankedProducts.slice(0, 30).map((item, index) => {
                  const pct = Math.max(6, Math.round((item.total / maxProductTotal) * 100))
                  const categoryName = item.categoryId ? categoryMap.get(item.categoryId) : null
                  return (
                    <tr key={item.productId}>
                      <td className="is-rank" data-label="#">
                        #{index + 1}
                      </td>
                      <td className="is-product-cell">
                        <Link to={`/admin/productos/${item.productId}`} className="admin-analytics__prod">
                          {item.image ? (
                            <img src={item.image} alt="" />
                          ) : (
                            <span className="admin-home-stock__ph" />
                          )}
                          <div>
                            <strong>{item.name}</strong>
                            {categoryName ? <small>{categoryName}</small> : null}
                            <div className="admin-analytics__prod-bar" aria-hidden="true">
                              <b style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </Link>
                      </td>
                      <td className="is-metric" data-label="Vistas">
                        {item.views}
                      </td>
                      <td className="is-metric" data-label="Carrito">
                        {item.cartAdds}
                      </td>
                      <td className="is-metric" data-label="WhatsApp">
                        {item.whatsappClicks}
                      </td>
                      <td className="is-metric" data-label="Botcito">
                        {item.chatClicks}
                      </td>
                      <td className="is-metric is-total-cell" data-label="Total">
                        <strong className="admin-analytics__total-pill">{item.total}</strong>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
