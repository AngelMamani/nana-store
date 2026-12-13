import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { formatPen } from "../../domain/catalog/money.ts"
import {
  OCCASION_OPTIONS,
  PRIORITY_OPTIONS,
  occasionLabel,
  priorityLabel,
  type CustomerProfileSample,
  type PurchaseOccasion,
  type PurchasePriority,
} from "../../domain/crm/entities.ts"
import type { KnnPrediction } from "../../domain/crm/knn.ts"
import { container } from "../../infrastructure/composition/container.ts"
import { useCatalog } from "../catalog/catalog-context.ts"
import { CustomerProfileForm } from "../crm/CustomerProfileForm.tsx"
import "../crm/crm-knn.css"
import { confirmAdminAction, showAdminError } from "./admin-alerts.ts"

type ActiveTab = "predictor" | "form" | "dataset"

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("es-PE", { dateStyle: "short", timeStyle: "short" })
}

export function AdminCrmKnnPage() {
  useCatalog()
  const categories = container.listCategories()
  const allProducts = container.listProducts()

  const [tab, setTab] = useState<ActiveTab>("predictor")
  const [samples, setSamples] = useState<CustomerProfileSample[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [copiedLink, setCopiedLink] = useState(false)

  // Predictor state
  const [age, setAge] = useState("22")
  const [budget, setBudget] = useState("80")
  const [monthlyPurchases, setMonthlyPurchases] = useState("2")
  const [occasion, setOccasion] = useState<PurchaseOccasion>("diario")
  const [priority, setPriority] = useState<PurchasePriority>("moda")
  const [kValue, setKValue] = useState("3")
  const [predictionError, setPredictionError] = useState("")
  const [prediction, setPrediction] = useState<KnnPrediction | null>(null)

  // Dataset search
  const [query, setQuery] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    const unsubscribe = container.subscribeCrmProfiles(
      (next) => {
        setSamples(next)
        setLoading(false)
        setLoadError("")
      },
      () => {
        setLoading(false)
        setLoadError(
          "No se pudo leer la colección crm_profiles en Firestore. Asegúrate de desplegar firestore.rules.",
        )
      },
    )
    return unsubscribe
  }, [])

  const categoryCount = useMemo(() => {
    return new Set(samples.map((item) => item.preferredCategoryId)).size
  }, [samples])

  const filteredSamples = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return samples
    return samples.filter((item) =>
      `${item.customerName} ${item.preferredCategoryName} ${occasionLabel(item.occasion)} ${priorityLabel(item.priority)}`
        .toLowerCase()
        .includes(needle),
    )
  }, [samples, query])

  const recommendedProducts = useMemo(() => {
    if (!prediction) return []
    return allProducts
      .filter((product) => product.categoryId === prediction.predictedCategoryId)
      .slice(0, 4)
  }, [allProducts, prediction])

  async function handleCopySurveyLink() {
    const url = `${window.location.origin}/encuesta`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2200)
    } catch {
      await showAdminError("Enlace de encuesta", `Comparte este enlace: ${url}`)
    }
  }

  function handlePredict(event: FormEvent) {
    event.preventDefault()
    setPredictionError("")

    const result = container.predictCustomerCategory(
      samples,
      {
        age: Number(age),
        budget: Number(budget),
        monthlyPurchases: Number(monthlyPurchases),
        occasion,
        priority,
      },
      Number(kValue),
    )

    if (!result.ok) {
      setPrediction(null)
      setPredictionError(result.error)
      return
    }

    setPrediction(result.value)
  }

  async function handleDelete(sample: CustomerProfileSample) {
    const ok = await confirmAdminAction({
      title: "Eliminar registro",
      text: `¿Eliminar el perfil de ${sample.customerName} (${sample.preferredCategoryName}) del dataset?`,
      confirmText: "Eliminar",
      icon: "warning",
      danger: true,
    })
    if (!ok) return

    setBusyId(sample.id)
    try {
      await container.removeCrmProfile(sample.id)
    } catch {
      await showAdminError("No se pudo eliminar", "Verifica tus permisos en Firestore.")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="admin-screen">
      <section className="admin-products-hero">
        <div>
          <p className="admin-kicker">CRM · Machine Learning</p>
          <h1>Recomendador KNN</h1>
          <p>
            Recolecta perfiles de clientes en Firestore, entrena en tiempo real y predice la
            categoría ideal mediante K-Vecinos Más Cercanos.
          </p>
        </div>
        <div className="crm-admin-hero-actions">
          <button type="button" className="crm-btn crm-btn--ghost" onClick={handleCopySurveyLink}>
            {copiedLink ? "¡Enlace copiado!" : "Copiar link /encuesta"}
          </button>
          <Link to="/encuesta" target="_blank" rel="noreferrer" className="crm-btn crm-btn--primary">
            Abrir formulario público
          </Link>
        </div>
      </section>

      {loadError && <div className="crm-alert crm-alert--error">{loadError}</div>}

      <section className="admin-users-kpis" aria-label="Resumen del modelo KNN">
        <div className="admin-inventory-kpi is-ink">
          <em>Dataset (Firestore)</em>
          <strong>{loading ? "…" : samples.length}</strong>
          <span>registros de entrenamiento</span>
        </div>
        <div className="admin-inventory-kpi is-pink">
          <em>Categorías cubiertas</em>
          <strong>{categoryCount}</strong>
          <span>de {categories.length} en la tienda</span>
        </div>
        <div className="admin-inventory-kpi is-mint">
          <em>Estado del modelo</em>
          <strong>{samples.length >= 3 ? "Listo" : "Recolectando"}</strong>
          <span>{samples.length >= 3 ? "KNN operativo" : "Agrega al menos 3 registros"}</span>
        </div>
      </section>

      <div className="crm-tabs" role="tablist" aria-label="Secciones CRM KNN">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "predictor"}
          className={`crm-tab ${tab === "predictor" ? "is-active" : ""}`}
          onClick={() => setTab("predictor")}
        >
          1. Predictor KNN
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "form"}
          className={`crm-tab ${tab === "form" ? "is-active" : ""}`}
          onClick={() => setTab("form")}
        >
          2. Registrar dato (Formulario)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "dataset"}
          className={`crm-tab ${tab === "dataset" ? "is-active" : ""}`}
          onClick={() => setTab("dataset")}
        >
          3. Base de datos ({samples.length})
        </button>
      </div>

      {tab === "predictor" && (
        <div className="crm-knn-layout">
          <section className="crm-panel crm-panel--sticky">
            <form className="crm-form" onSubmit={handlePredict}>
              <div className="crm-form__head">
                <h2>Evaluar cliente nuevo</h2>
                <p>Ingresa los 5 datos del cliente y elige cuántos vecinos (K) comparar.</p>
              </div>

              <div className="crm-form__grid">
                <label className="crm-field">
                  <span>Edad (años)</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    required
                    value={age}
                    onChange={(event) => setAge(event.target.value)}
                  />
                </label>

                <label className="crm-field">
                  <span>Presupuesto aprox. (S/)</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    step="0.5"
                    required
                    value={budget}
                    onChange={(event) => setBudget(event.target.value)}
                  />
                </label>

                <label className="crm-field">
                  <span>Compras al mes</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    required
                    value={monthlyPurchases}
                    onChange={(event) => setMonthlyPurchases(event.target.value)}
                  />
                </label>

                <label className="crm-field">
                  <span>Valor de K (vecinos)</span>
                  <select value={kValue} onChange={(event) => setKValue(event.target.value)}>
                    <option value="1">K = 1</option>
                    <option value="3">K = 3 (recomendado)</option>
                    <option value="5">K = 5</option>
                    <option value="7">K = 7</option>
                  </select>
                </label>

                <label className="crm-field">
                  <span>Ocasión de compra</span>
                  <select
                    value={occasion}
                    onChange={(event) => setOccasion(event.target.value as PurchaseOccasion)}
                  >
                    {OCCASION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="crm-field">
                  <span>Prioridad al comprar</span>
                  <select
                    value={priority}
                    onChange={(event) => setPriority(event.target.value as PurchasePriority)}
                  >
                    {PRIORITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {predictionError && (
                <div className="crm-alert crm-alert--error" role="alert">
                  {predictionError}
                </div>
              )}

              <div className="crm-form__actions">
                <button
                  type="submit"
                  className="crm-btn crm-btn--primary"
                  disabled={samples.length === 0}
                >
                  Predecir con KNN
                </button>
              </div>
            </form>
          </section>

          <section className="crm-panel">
            {!prediction ? (
              <div className="crm-empty">
                <p>
                  {samples.length === 0
                    ? "Todavía no hay registros en Firestore. Ve a la pestaña «2. Registrar dato» o comparte /encuesta para llenar tu dataset."
                    : "Completa los datos de la izquierda y pulsa «Predecir con KNN» para ver la categoría recomendada y los K vecinos más cercanos."}
                </p>
              </div>
            ) : (
              <div>
                <div className="crm-result-hero">
                  <div>
                    <small>Categoría recomendada (K = {prediction.kUsed})</small>
                    <h3>{prediction.predictedCategoryName}</h3>
                  </div>
                  <span className="crm-confidence-pill">{prediction.confidence}% coincidencia</span>
                </div>

                <h4 className="crm-section-title">Distribución de votos entre los {prediction.kUsed} vecinos</h4>
                <div className="crm-votes">
                  {prediction.votes.map((vote) => (
                    <div key={vote.categoryId} className="crm-vote-row">
                      <strong>{vote.categoryName}</strong>
                      <div className="crm-vote-bar">
                        <span style={{ width: `${vote.percentage}%` }} />
                      </div>
                      <span>
                        {vote.count}/{prediction.kUsed} ({vote.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>

                <h4 className="crm-section-title">Los {prediction.kUsed} vecinos más cercanos (distancia euclidiana)</h4>
                <div className="admin-table-wrapper">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Cliente</th>
                        <th>Perfil</th>
                        <th>Categoría</th>
                        <th>Distancia</th>
                        <th>Similitud</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prediction.neighbors.map((neighbor, index) => (
                        <tr key={neighbor.sample.id}>
                          <td>{index + 1}</td>
                          <td>
                            <strong>{neighbor.sample.customerName}</strong>
                          </td>
                          <td>
                            {neighbor.sample.age} años · {formatPen(neighbor.sample.budget)} ·{" "}
                            {neighbor.sample.monthlyPurchases}/mes ·{" "}
                            {occasionLabel(neighbor.sample.occasion)} ·{" "}
                            {priorityLabel(neighbor.sample.priority)}
                          </td>
                          <td>
                            <span className="crm-pill">{neighbor.sample.preferredCategoryName}</span>
                          </td>
                          <td>{neighbor.distance.toFixed(3)}</td>
                          <td>{neighbor.similarity}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {recommendedProducts.length > 0 && (
                  <>
                    <h4 className="crm-section-title">
                      Productos de NaNa Store para recomendar ({prediction.predictedCategoryName})
                    </h4>
                    <div className="crm-reco-grid">
                      {recommendedProducts.map((product) => (
                        <Link
                          key={product.id}
                          to={`/p/${product.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="crm-reco-card"
                        >
                          {product.image && <img src={product.image} alt={product.name} />}
                          <strong>{product.name}</strong>
                          <span>{formatPen(product.price)}</span>
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "form" && (
        <section className="crm-panel" style={{ maxWidth: 740 }}>
          <CustomerProfileForm
            categories={categories}
            title="Registrar perfil de entrenamiento"
            subtitle="Cada registro se guarda al instante en Firestore (colección crm_profiles) y queda disponible para el modelo KNN."
            submitLabel="Guardar registro de entrenamiento"
          />
        </section>
      )}

      {tab === "dataset" && (
        <section className="admin-products-table admin-card">
          <div className="admin-products-toolbar" style={{ padding: "14px 16px 0" }}>
            <label className="admin-products-search">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nombre, categoría, ocasión o prioridad…"
              />
            </label>
          </div>

          {filteredSamples.length === 0 ? (
            <div className="crm-empty">
              <p>
                {samples.length === 0
                  ? "Aún no hay registros guardados en Firestore."
                  : "No hay registros que coincidan con la búsqueda."}
              </p>
            </div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Edad</th>
                    <th>Presupuesto</th>
                    <th>Compras/mes</th>
                    <th>Ocasión</th>
                    <th>Prioridad</th>
                    <th>Categoría (Etiqueta)</th>
                    <th>Fecha</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSamples.map((sample) => (
                    <tr key={sample.id}>
                      <td>
                        <strong>{sample.customerName}</strong>
                      </td>
                      <td>{sample.age}</td>
                      <td>{formatPen(sample.budget)}</td>
                      <td>{sample.monthlyPurchases}</td>
                      <td>{occasionLabel(sample.occasion)}</td>
                      <td>{priorityLabel(sample.priority)}</td>
                      <td>
                        <span className="crm-pill">{sample.preferredCategoryName}</span>
                      </td>
                      <td>{formatDate(sample.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="crm-btn crm-btn--danger"
                          disabled={busyId === sample.id}
                          onClick={() => void handleDelete(sample)}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
