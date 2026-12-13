import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  type DocumentData,
} from "firebase/firestore"
import type {
  CustomerProfileSample,
  PurchaseOccasion,
  PurchasePriority,
} from "../../domain/crm/entities.ts"
import type { CrmProfileRepository } from "../../domain/crm/ports.ts"
import { firebaseDb } from "../firebase/firebase.ts"

const COLLECTION = "crm_profiles"

function toNum(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function toOccasion(value: unknown): PurchaseOccasion {
  if (value === "diario" || value === "regalo" || value === "evento") return value
  return "diario"
}

function toPriority(value: unknown): PurchasePriority {
  if (value === "precio" || value === "moda" || value === "calidad") return value
  return "precio"
}

function mapDoc(id: string, data: DocumentData): CustomerProfileSample {
  return {
    id,
    customerName:
      typeof data.customerName === "string" && data.customerName.trim()
        ? data.customerName
        : "Cliente anónimo",
    age: toNum(data.age, 25),
    budget: toNum(data.budget, 50),
    monthlyPurchases: toNum(data.monthlyPurchases, 1),
    occasion: toOccasion(data.occasion),
    priority: toPriority(data.priority),
    preferredCategoryId:
      typeof data.preferredCategoryId === "string" ? data.preferredCategoryId : "",
    preferredCategoryName:
      typeof data.preferredCategoryName === "string" ? data.preferredCategoryName : "Sin categoría",
    createdAt: typeof data.createdAt === "string" ? data.createdAt : new Date(0).toISOString(),
  }
}

function sortNewestFirst(items: CustomerProfileSample[]): CustomerProfileSample[] {
  return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export class FirestoreCrmProfileRepository implements CrmProfileRepository {
  async list(): Promise<CustomerProfileSample[]> {
    const snap = await getDocs(collection(firebaseDb, COLLECTION))
    return sortNewestFirst(snap.docs.map((item) => mapDoc(item.id, item.data())))
  }

  async save(sample: CustomerProfileSample): Promise<void> {
    await setDoc(doc(firebaseDb, COLLECTION, sample.id), {
      customerName: sample.customerName,
      age: sample.age,
      budget: sample.budget,
      monthlyPurchases: sample.monthlyPurchases,
      occasion: sample.occasion,
      priority: sample.priority,
      preferredCategoryId: sample.preferredCategoryId,
      preferredCategoryName: sample.preferredCategoryName,
      createdAt: sample.createdAt,
    })
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(firebaseDb, COLLECTION, id))
  }

  subscribe(
    onData: (samples: CustomerProfileSample[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    return onSnapshot(
      collection(firebaseDb, COLLECTION),
      (snap) => {
        const items = sortNewestFirst(snap.docs.map((item) => mapDoc(item.id, item.data())))
        onData(items)
      },
      (err) => onError?.(err),
    )
  }
}
