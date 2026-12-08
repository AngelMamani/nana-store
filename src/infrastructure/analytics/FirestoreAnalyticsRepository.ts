import {
  collection,
  doc,
  increment,
  onSnapshot,
  setDoc,
  type DocumentData,
} from "firebase/firestore"
import type {
  AnalyticsSnapshot,
  DailyAnalytics,
  ProductAnalytics,
  ShareNetwork,
} from "../../domain/analytics/entities.ts"
import type { Product } from "../../domain/catalog/entities.ts"
import { firebaseDb } from "../firebase/firebase.ts"

const VISITOR_ID_KEY = "nana-store.visitor-id"
const LAST_VISIT_DATE_KEY = "nana-store.last-visit-date"

function localDateKey(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY)
    if (existing) return existing
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(VISITOR_ID_KEY, created)
    return created
  } catch {
    return `${Date.now()}`
  }
}

function shouldCountUniqueToday(today: string): boolean {
  getOrCreateVisitorId()
  try {
    const last = localStorage.getItem(LAST_VISIT_DATE_KEY)
    if (last === today) return false
    localStorage.setItem(LAST_VISIT_DATE_KEY, today)
    return true
  } catch {
    return false
  }
}

function toNum(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

function mapDaily(id: string, data: DocumentData): DailyAnalytics {
  const rawShares = (data.shareByNetwork && typeof data.shareByNetwork === "object"
    ? data.shareByNetwork
    : {}) as Record<string, unknown>

  const shareByNetwork: Partial<Record<ShareNetwork, number>> = {}
  for (const [key, value] of Object.entries(rawShares)) {
    const num = toNum(value)
    if (num > 0) {
      shareByNetwork[key as ShareNetwork] = num
    }
  }

  return {
    date: typeof data.date === "string" ? data.date : id,
    uniqueVisitors: toNum(data.uniqueVisitors),
    pageViews: toNum(data.pageViews),
    productViews: toNum(data.productViews),
    cartAdds: toNum(data.cartAdds),
    whatsappClicks: toNum(data.whatsappClicks),
    chatbotOpens: toNum(data.chatbotOpens),
    chatbotQueries: toNum(data.chatbotQueries),
    shares: toNum(data.shares),
    shareByNetwork,
  }
}

function mapProduct(id: string, data: DocumentData): ProductAnalytics {
  return {
    productId: typeof data.productId === "string" ? data.productId : id,
    name: typeof data.name === "string" ? data.name : "Producto",
    image: typeof data.image === "string" ? data.image : null,
    categoryId: typeof data.categoryId === "string" ? data.categoryId : null,
    views: toNum(data.views),
    cartAdds: toNum(data.cartAdds),
    whatsappClicks: toNum(data.whatsappClicks),
    chatClicks: toNum(data.chatClicks),
    lastInteractedAt: typeof data.lastInteractedAt === "string" ? data.lastInteractedAt : null,
  }
}

export class FirestoreAnalyticsRepository {
  #recentEvents = new Map<string, number>()

  #isDuplicate(key: string, windowMs = 2000): boolean {
    const now = Date.now()
    const prev = this.#recentEvents.get(key)
    if (prev && now - prev < windowMs) return true
    this.#recentEvents.set(key, now)
    return false
  }

  async #bumpDaily(fields: Record<string, unknown>): Promise<void> {
    const date = localDateKey()
    try {
      await setDoc(
        doc(firebaseDb, "analytics_daily", date),
        {
          date,
          ...fields,
        },
        { merge: true },
      )
    } catch {
      /* ignore write errors (e.g. offline or pending rules deploy) */
    }
  }

  async #bumpProduct(
    product: Pick<Product, "id" | "name" | "image" | "categoryId">,
    fields: Record<string, unknown>,
  ): Promise<void> {
    if (!product.id) return
    try {
      await setDoc(
        doc(firebaseDb, "analytics_products", product.id),
        {
          productId: product.id,
          name: product.name,
          image: product.image ?? null,
          categoryId: product.categoryId ?? null,
          lastInteractedAt: new Date().toISOString(),
          ...fields,
        },
        { merge: true },
      )
    } catch {
      /* ignore write errors */
    }
  }

  trackPageView(path: string): void {
    if (this.#isDuplicate(`page:${path}`, 1500)) return
    const today = localDateKey()
    const isNewVisitorToday = shouldCountUniqueToday(today)
    void this.#bumpDaily({
      pageViews: increment(1),
      ...(isNewVisitorToday ? { uniqueVisitors: increment(1) } : {}),
    })
  }

  trackProductView(product: Pick<Product, "id" | "name" | "image" | "categoryId">): void {
    if (this.#isDuplicate(`product-view:${product.id}`, 2500)) return
    void this.#bumpProduct(product, { views: increment(1) })
    void this.#bumpDaily({ productViews: increment(1) })
  }

  trackProductCartAdd(product: Pick<Product, "id" | "name" | "image" | "categoryId">): void {
    if (this.#isDuplicate(`cart:${product.id}`, 800)) return
    void this.#bumpProduct(product, { cartAdds: increment(1) })
    void this.#bumpDaily({ cartAdds: increment(1) })
  }

  trackProductWhatsapp(product: Pick<Product, "id" | "name" | "image" | "categoryId">): void {
    if (this.#isDuplicate(`wa:${product.id}`, 1200)) return
    void this.#bumpProduct(product, { whatsappClicks: increment(1) })
    void this.#bumpDaily({ whatsappClicks: increment(1) })
  }

  trackProductChatClick(product: Pick<Product, "id" | "name" | "image" | "categoryId">): void {
    if (this.#isDuplicate(`chat-click:${product.id}`, 1200)) return
    void this.#bumpProduct(product, { chatClicks: increment(1) })
  }

  trackChatbotOpen(): void {
    if (this.#isDuplicate("chat-open", 10_000)) return
    void this.#bumpDaily({ chatbotOpens: increment(1) })
  }

  trackChatbotQuery(): void {
    void this.#bumpDaily({ chatbotQueries: increment(1) })
  }

  trackShare(network: ShareNetwork): void {
    if (this.#isDuplicate(`share:${network}`, 1000)) return
    void this.#bumpDaily({
      shares: increment(1),
      shareByNetwork: {
        [network]: increment(1),
      },
    })
  }

  subscribe(
    onData: (snapshot: AnalyticsSnapshot) => void,
    onError?: (error: Error) => void,
  ): () => void {
    let daily: DailyAnalytics[] = []
    let products: ProductAnalytics[] = []

    const emit = () => {
      onData({ daily, products })
    }

    const unsubDaily = onSnapshot(
      collection(firebaseDb, "analytics_daily"),
      (snap) => {
        daily = snap.docs
          .map((item) => mapDaily(item.id, item.data()))
          .sort((a, b) => a.date.localeCompare(b.date))
        emit()
      },
      (err) => onError?.(err),
    )

    const unsubProducts = onSnapshot(
      collection(firebaseDb, "analytics_products"),
      (snap) => {
        products = snap.docs.map((item) => mapProduct(item.id, item.data()))
        emit()
      },
      (err) => onError?.(err),
    )

    return () => {
      unsubDaily()
      unsubProducts()
    }
  }
}
