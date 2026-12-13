export type PurchaseOccasion = "diario" | "regalo" | "evento"

export type PurchasePriority = "precio" | "moda" | "calidad"

export type CustomerProfileFeatures = {
  age: number
  budget: number
  monthlyPurchases: number
  occasion: PurchaseOccasion
  priority: PurchasePriority
}

export type CustomerProfileSample = CustomerProfileFeatures & {
  id: string
  customerName: string
  preferredCategoryId: string
  preferredCategoryName: string
  createdAt: string
}

export type NewCustomerProfileInput = CustomerProfileFeatures & {
  customerName?: string
  preferredCategoryId: string
  preferredCategoryName: string
}

export const OCCASION_OPTIONS: { value: PurchaseOccasion; label: string }[] = [
  { value: "diario", label: "Uso diario" },
  { value: "regalo", label: "Regalo" },
  { value: "evento", label: "Evento especial" },
]

export const PRIORITY_OPTIONS: { value: PurchasePriority; label: string }[] = [
  { value: "precio", label: "Precio económico" },
  { value: "moda", label: "Tendencia / Moda" },
  { value: "calidad", label: "Calidad / Durabilidad" },
]

export function occasionLabel(value: PurchaseOccasion): string {
  return OCCASION_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function priorityLabel(value: PurchasePriority): string {
  return PRIORITY_OPTIONS.find((item) => item.value === value)?.label ?? value
}
