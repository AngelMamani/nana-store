import type {
  CustomerProfileFeatures,
  NewCustomerProfileInput,
  PurchaseOccasion,
  PurchasePriority,
} from "./entities.ts"

const VALID_OCCASIONS = new Set<PurchaseOccasion>(["diario", "regalo", "evento"])
const VALID_PRIORITIES = new Set<PurchasePriority>(["precio", "moda", "calidad"])

export function validateProfileFeatures(features: CustomerProfileFeatures): string | null {
  if (!Number.isFinite(features.age) || features.age < 10 || features.age > 100) {
    return "Ingresa una edad válida entre 10 y 100 años."
  }
  if (!Number.isFinite(features.budget) || features.budget <= 0 || features.budget > 10000) {
    return "Ingresa un presupuesto aproximado válido en soles (mayor a 0)."
  }
  if (
    !Number.isFinite(features.monthlyPurchases) ||
    features.monthlyPurchases < 0 ||
    features.monthlyPurchases > 60
  ) {
    return "Ingresa una frecuencia de compras al mes válida (0 a 60)."
  }
  if (!VALID_OCCASIONS.has(features.occasion)) {
    return "Selecciona una ocasión de compra válida."
  }
  if (!VALID_PRIORITIES.has(features.priority)) {
    return "Selecciona una prioridad al comprar válida."
  }
  return null
}

export function validateNewCustomerProfile(input: NewCustomerProfileInput): string | null {
  const featureError = validateProfileFeatures(input)
  if (featureError) return featureError

  if (!input.preferredCategoryId.trim() || !input.preferredCategoryName.trim()) {
    return "Selecciona la categoría preferida."
  }
  if (input.customerName && input.customerName.trim().length > 80) {
    return "El nombre del cliente no debe superar los 80 caracteres."
  }
  return null
}
