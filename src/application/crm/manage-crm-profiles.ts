import type {
  CustomerProfileFeatures,
  CustomerProfileSample,
  NewCustomerProfileInput,
} from "../../domain/crm/entities.ts"
import { runKnnPrediction, type KnnPrediction } from "../../domain/crm/knn.ts"
import type { CrmProfileRepository } from "../../domain/crm/ports.ts"
import {
  validateNewCustomerProfile,
  validateProfileFeatures,
} from "../../domain/crm/validation.ts"

export type RecordCrmProfileResult =
  | { ok: true; value: CustomerProfileSample }
  | { ok: false; error: string }

function createProfileId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `crm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export async function listCrmProfiles(
  repo: CrmProfileRepository,
): Promise<CustomerProfileSample[]> {
  return repo.list()
}

export async function recordCrmProfile(
  repo: CrmProfileRepository,
  input: NewCustomerProfileInput,
): Promise<RecordCrmProfileResult> {
  const error = validateNewCustomerProfile(input)
  if (error) return { ok: false, error }

  const sample: CustomerProfileSample = {
    id: createProfileId(),
    customerName: input.customerName?.trim() || "Cliente anónimo",
    age: Math.round(input.age),
    budget: Math.round(input.budget * 100) / 100,
    monthlyPurchases: Math.round(input.monthlyPurchases),
    occasion: input.occasion,
    priority: input.priority,
    preferredCategoryId: input.preferredCategoryId.trim(),
    preferredCategoryName: input.preferredCategoryName.trim(),
    createdAt: new Date().toISOString(),
  }

  await repo.save(sample)
  return { ok: true, value: sample }
}

export async function removeCrmProfile(
  repo: CrmProfileRepository,
  id: string,
): Promise<void> {
  await repo.remove(id)
}

export function predictCustomerCategory(
  samples: CustomerProfileSample[],
  features: CustomerProfileFeatures,
  k: number,
): { ok: true; value: KnnPrediction } | { ok: false; error: string } {
  const error = validateProfileFeatures(features)
  if (error) return { ok: false, error }

  const prediction = runKnnPrediction(samples, features, k)
  if (!prediction) {
    return {
      ok: false,
      error: "Aún no hay registros de entrenamiento en la base de datos.",
    }
  }
  return { ok: true, value: prediction }
}
