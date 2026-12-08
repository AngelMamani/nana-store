export type ShareNetwork =
  | "whatsapp"
  | "facebook"
  | "instagram"
  | "tiktok"
  | "telegram"
  | "x"
  | "copy"
  | "native"

export type DailyAnalytics = {
  date: string
  uniqueVisitors: number
  pageViews: number
  productViews: number
  cartAdds: number
  whatsappClicks: number
  chatbotOpens: number
  chatbotQueries: number
  shares: number
  shareByNetwork: Partial<Record<ShareNetwork, number>>
}

export type ProductAnalytics = {
  productId: string
  name: string
  image: string | null
  categoryId: string | null
  views: number
  cartAdds: number
  whatsappClicks: number
  chatClicks: number
  lastInteractedAt: string | null
}

export type AnalyticsSnapshot = {
  daily: DailyAnalytics[]
  products: ProductAnalytics[]
}

export function totalProductInteractions(item: ProductAnalytics): number {
  return item.views + item.cartAdds + item.whatsappClicks + item.chatClicks
}
