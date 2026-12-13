import { useState, type FormEvent } from "react"
import type { Category } from "../../domain/catalog/entities.ts"
import {
  OCCASION_OPTIONS,
  PRIORITY_OPTIONS,
  type CustomerProfileSample,
  type PurchaseOccasion,
  type PurchasePriority,
} from "../../domain/crm/entities.ts"
import { container } from "../../infrastructure/composition/container.ts"
import "./crm-knn.css"

export type CustomerProfileFormProps = {
  categories: Category[]
  defaultCustomerName?: string
  title?: string
  subtitle?: string
  submitLabel?: string
  onSaved?: (sample: CustomerProfileSample) => void
}

export function CustomerProfileForm({
  categories,
  defaultCustomerName = "",
  title = "Perfil de cliente (CRM)",
  subtitle = "Completa estos datos para registrar el perfil en la base de datos y entrenar el modelo KNN.",
  submitLabel = "Guardar en base de datos",
  onSaved,
}: CustomerProfileFormProps) {
  const [customerName, setCustomerName] = useState(defaultCustomerName)
  const [age, setAge] = useState("")
  const [budget, setBudget] = useState("")
  const [monthlyPurchases, setMonthlyPurchases] = useState("2")
  const [occasion, setOccasion] = useState<PurchaseOccasion>("diario")
  const [priority, setPriority] = useState<PurchasePriority>("moda")
  const [preferredCategoryId, setPreferredCategoryId] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [savedSample, setSavedSample] = useState<CustomerProfileSample | null>(null)

  const selectedCategoryId = preferredCategoryId || categories[0]?.id || ""

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError("")
    setSavedSample(null)

    const category = categories.find((item) => item.id === selectedCategoryId)
    if (!category) {
      setError("Selecciona una categoría válida de la tienda.")
      return
    }

    setPending(true)
    try {
      const result = await container.recordCrmProfile({
        customerName,
        age: Number(age),
        budget: Number(budget),
        monthlyPurchases: Number(monthlyPurchases),
        occasion,
        priority,
        preferredCategoryId: category.id,
        preferredCategoryName: category.name,
      })

      if (!result.ok) {
        setError(result.error)
        return
      }

      setSavedSample(result.value)
      setCustomerName(defaultCustomerName)
      setAge("")
      setBudget("")
      setMonthlyPurchases("2")
      setOccasion("diario")
      setPriority("moda")
      onSaved?.(result.value)
    } catch (err) {
      console.error("Error al guardar perfil CRM:", err)
      setError("No se pudo guardar en Firestore. Verifica tu conexión o las reglas de seguridad.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="crm-form" onSubmit={handleSubmit}>
      <div className="crm-form__head">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>

      <div className="crm-form__grid">
        <label className="crm-field crm-field--full">
          <span>
            Nombre del cliente <em>(opcional — solo referencia CRM)</em>
          </span>
          <input
            type="text"
            maxLength={80}
            placeholder="Ej. María López"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
          />
        </label>

        <label className="crm-field">
          <span>Edad (años)</span>
          <input
            type="number"
            min={10}
            max={100}
            required
            placeholder="Ej. 22"
            value={age}
            onChange={(event) => setAge(event.target.value)}
          />
        </label>

        <label className="crm-field">
          <span>Presupuesto aprox. por compra (S/)</span>
          <input
            type="number"
            min={1}
            max={10000}
            step="0.5"
            required
            placeholder="Ej. 80"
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
            placeholder="Ej. 2"
            value={monthlyPurchases}
            onChange={(event) => setMonthlyPurchases(event.target.value)}
          />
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
          <span>¿Qué prioriza más al comprar?</span>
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

        <label className="crm-field crm-field--highlight">
          <span>Categoría preferida (Etiqueta KNN)</span>
          <select
            required
            value={selectedCategoryId}
            onChange={(event) => setPreferredCategoryId(event.target.value)}
            disabled={categories.length === 0}
          >
            {categories.length === 0 ? (
              <option value="">Cargando categorías…</option>
            ) : (
              categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))
            )}
          </select>
        </label>
      </div>

      {error && (
        <div className="crm-alert crm-alert--error" role="alert">
          {error}
        </div>
      )}

      {savedSample && (
        <div className="crm-alert crm-alert--success" role="status">
          Registro guardado correctamente ({savedSample.customerName} →{" "}
          <strong>{savedSample.preferredCategoryName}</strong>). El modelo KNN ya puede usar este
          dato.
        </div>
      )}

      <div className="crm-form__actions">
        <button
          type="submit"
          className="crm-btn crm-btn--primary"
          disabled={pending || categories.length === 0}
        >
          {pending ? "Guardando…" : submitLabel}
        </button>
      </div>
    </form>
  )
}
