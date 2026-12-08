import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, useLocation } from "react-router-dom"
import botcitoAvatar from "../../assets/botcito.png"
import type { Category, Product, StoreProfile } from "../../domain/catalog/entities.ts"
import { formatPen } from "../../domain/catalog/money.ts"
import { summarizePrice } from "../../domain/catalog/pricing.ts"
import { productStock } from "../../domain/catalog/stock.ts"
import { container } from "../../infrastructure/composition/container.ts"
import { useCatalog } from "../catalog/catalog-context.ts"
import { CloseIcon, SendIcon, SparklesIcon } from "./Icons.tsx"
import { SantaHatBadge } from "./ChristmasDecor.tsx"

type ChatMessage = {
  id: string
  role: "user" | "model"
  text: string
  productIds?: string[]
}

const QUICK_PROMPTS = [
  "¿Qué ofertas tienen hoy?",
  "Muéstrame vestidos de niña",
  "Ropa cómoda para bebé",
  "¿Cuáles son los destacados?",
]

const PRODUCT_TAG_RE = /\[\[producto:([^\]]+)\]\]/g

function summarizeProductLine(product: Product, categoryMap: Map<string, string>): string {
  const price = summarizePrice(product)
  const stock = productStock(product)
  const cat = product.categoryId ? categoryMap.get(product.categoryId) ?? "General" : "General"
  const promoText =
    price.offer && price.compareAt !== null
      ? `Oferta ${formatPen(price.amount)} (antes ${formatPen(price.compareAt)})`
      : `${price.from ? "Desde " : ""}${formatPen(price.amount)}`

  const availableOptions =
    product.variants.length > 0
      ? [
          ...new Set(
            product.variants
              .filter((v) => v.stock === null || v.stock > 0)
              .flatMap((v) => v.options.map((o) => o.title)),
          ),
        ].slice(0, 10)
      : product.variations.flatMap((v) => v.options.map((o) => o.title)).slice(0, 10)

  const desc = product.description
    ? product.description.replace(/\s+/g, " ").trim().slice(0, 90)
    : ""

  const flags = [
    product.pin ? "Destacado" : "",
    price.offer ? "En oferta" : "",
    stock === 0 ? "Agotado" : stock !== null ? `Stock:${stock}` : "Disponible",
  ]
    .filter(Boolean)
    .join(", ")

  return [
    `ID:${product.id}`,
    product.name,
    `Cat:${cat}`,
    promoText,
    flags,
    availableOptions.length > 0 ? `Opciones:${availableOptions.join("/")}` : "",
    desc ? `Desc:${desc}` : "",
  ]
    .filter(Boolean)
    .join(" | ")
}

function buildCatalogContext(
  store: StoreProfile,
  categories: Category[],
  products: Product[],
): string {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]))
  const header = [
    `Tienda: ${store.name}`,
    store.address ? `Dirección: ${store.address}` : "",
    store.whatsapp ? `WhatsApp: ${store.whatsapp}` : "",
    `Categorías: ${categories.map((c) => c.name).join(", ")}`,
    `Total productos: ${products.length}`,
    "Listado de productos:",
  ]
    .filter(Boolean)
    .join("\n")

  const lines = products.map((product) => summarizeProductLine(product, categoryMap))
  return `${header}\n${lines.join("\n")}`
}

function parseReplyProducts(rawText: string, validIds: Set<string>): {
  cleanText: string
  productIds: string[]
} {
  const found: string[] = []
  const seen = new Set<string>()
  const cleanText = rawText
    .replace(PRODUCT_TAG_RE, (_, rawId: string) => {
      const id = rawId.trim()
      if (validIds.has(id) && !seen.has(id)) {
        seen.add(id)
        found.push(id)
      }
      return ""
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/ {2,}/g, " ")
    .trim()

  return { cleanText, productIds: found.slice(0, 4) }
}

function localFallbackReply(query: string, products: Product[]): {
  text: string
  productIds: string[]
} {
  const matches = container.searchCatalog(query, "relevance").slice(0, 3)
  if (matches.length > 0) {
    return {
      text: "Aquí tienes algunas opciones reales de nuestra tienda relacionadas con tu consulta:",
      productIds: matches.map((p) => p.id),
    }
  }
  const featured = products.filter((p) => p.pin || summarizePrice(p).offer).slice(0, 3)
  const picks = featured.length > 0 ? featured : products.slice(0, 3)
  return {
    text: "Soy el asistente de NaNa Store y solo puedo ayudarte con nuestros productos. ¡Mira estas prendas destacadas que te pueden encantar!",
    productIds: picks.map((p) => p.id),
  }
}

export function ProductChatbot({ cookiesOpen }: { cookiesOpen: boolean }) {
  useCatalog()
  const location = useLocation()
  const store = container.getStore()
  const categories = container.listCategories()
  const products = container.listProducts()

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "model",
      text: `¡Hola! Soy Botcito de ${store.name}. Pregúntame por prendas, tallas, precios, ofertas o stock en tiempo real.`,
    },
  ])

  const bodyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const msgSeqRef = useRef(0)

  const validProductIds = new Set(products.map((item) => item.id))
  const catalogContext = buildCatalogContext(store, categories, products)
  const productMatch = location.pathname.match(/^\/p\/([^/]+)/)
  const viewedProduct = productMatch
    ? container.getProductById(decodeURIComponent(productMatch[1]))
    : null
  const currentProductHint = viewedProduct
    ? summarizeProductLine(viewedProduct, new Map(categories.map((c) => [c.id, c.name])))
    : undefined

  useEffect(() => {
    if (!open) return
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" })
    const timer = window.setTimeout(() => inputRef.current?.focus(), 140)
    return () => window.clearTimeout(timer)
  }, [open, messages, sending])

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 9000)
    return () => window.clearTimeout(timer)
  }, [])

  function toggleOpen() {
    setShowHint(false)
    setOpen((prev) => {
      const next = !prev
      if (next) container.analytics.trackChatbotOpen()
      return next
    })
  }

  async function sendText(raw: string) {
    const text = raw.trim()
    if (!text || sending) return

    const nextSeq = () => {
      msgSeqRef.current += 1
      return msgSeqRef.current
    }

    const userTurn: ChatMessage = {
      id: `u-${nextSeq()}`,
      role: "user",
      text,
    }

    const nextHistory = [...messages, userTurn]
    setMessages(nextHistory)
    setInput("")
    setSending(true)
    container.analytics.trackChatbotQuery()

    try {
      const apiHistory = nextHistory
        .filter((item) => item.id !== "welcome")
        .slice(-10)
        .map((item) => ({ role: item.role, text: item.text }))

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiHistory,
          catalogContext,
          storeName: store.name,
          storeWhatsapp: store.whatsapp,
          currentProductHint,
        }),
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      const data = (await response.json()) as { reply?: string }
      if (!data.reply) {
        throw new Error("Empty reply")
      }

      const parsed = parseReplyProducts(data.reply, validProductIds)
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${nextSeq()}`,
          role: "model",
          text: parsed.cleanText || "Aquí tienes las opciones de nuestra tienda:",
          productIds: parsed.productIds,
        },
      ])
    } catch {
      const fallback = localFallbackReply(text, products)
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${nextSeq()}`,
          role: "model",
          text: fallback.text,
          productIds: fallback.productIds,
        },
      ])
    } finally {
      setSending(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void sendText(input)
  }

  return (
    <div className={`botcito ${cookiesOpen ? "is-cookies-offset" : ""}`}>
      {open ? (
        <section className="botcito-panel" aria-label="Asistente virtual de productos">
          <header className="botcito-panel__head">
            <div className="botcito-panel__identity">
              <div className="botcito-panel__avatar">
                <img src={botcitoAvatar} alt="Botcito NaNa" />
                <span className="botcito-panel__online" aria-hidden="true" />
              </div>
              <div>
                <strong>Botcito {store.name}</strong>
                <span>
                  <SparklesIcon />
                  Asistente de productos en tiempo real
                </span>
              </div>
            </div>
            <button
              type="button"
              className="botcito-panel__close"
              onClick={() => setOpen(false)}
              aria-label="Cerrar asistente"
            >
              <CloseIcon />
            </button>
          </header>

          <div className="botcito-panel__body" ref={bodyRef}>
            {messages.map((message) => {
              const suggested = (message.productIds ?? [])
                .map((id) => container.getProductById(id))
                .filter((item): item is Product => Boolean(item))

              return (
                <div
                  key={message.id}
                  className={`botcito-msg ${message.role === "user" ? "is-user" : "is-bot"}`}
                >
                  {message.role === "model" ? (
                    <img className="botcito-msg__avatar" src={botcitoAvatar} alt="" aria-hidden="true" />
                  ) : null}
                  <div className="botcito-msg__stack">
                    <div className="botcito-msg__bubble">{message.text}</div>
                    {suggested.length > 0 ? (
                      <div className="botcito-cards">
                        {suggested.map((product) => {
                          const price = summarizePrice(product)
                          const stock = productStock(product)
                          return (
                            <Link
                              key={product.id}
                              to={`/p/${product.id}`}
                              className="botcito-card"
                              onClick={() => {
                                container.analytics.trackProductChatClick(product)
                              }}
                            >
                              <div className="botcito-card__thumb">
                                {product.image ? (
                                  <img src={product.image} alt={product.name} />
                                ) : (
                                  <span>NaNa</span>
                                )}
                              </div>
                              <div className="botcito-card__info">
                                <strong>{product.name}</strong>
                                <div className="botcito-card__meta">
                                  <b>{formatPen(price.amount)}</b>
                                  {price.offer && price.compareAt !== null ? (
                                    <s>{formatPen(price.compareAt)}</s>
                                  ) : null}
                                  {stock === 0 ? (
                                    <em className="is-out">Agotado</em>
                                  ) : stock !== null ? (
                                    <em>{stock} disp.</em>
                                  ) : null}
                                </div>
                              </div>
                            </Link>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
              )
            })}

            {messages.length === 1 ? (
              <div className="botcito-chips">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="botcito-chip"
                    onClick={() => void sendText(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}

            {sending ? (
              <div className="botcito-msg is-bot">
                <img className="botcito-msg__avatar" src={botcitoAvatar} alt="" aria-hidden="true" />
                <div className="botcito-msg__bubble is-typing" aria-label="Escribiendo">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            ) : null}
          </div>

          <form className="botcito-panel__form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Pregunta por tallas, precios o prendas…"
              aria-label="Escribe tu consulta sobre productos"
              disabled={sending}
            />
            <button type="submit" disabled={sending || !input.trim()} aria-label="Enviar">
              <SendIcon />
            </button>
          </form>
        </section>
      ) : null}

      {!open && showHint ? (
        <button type="button" className="botcito-hint" onClick={toggleOpen}>
          ¿Buscas una prenda o talla? Pregúntale a Botcito
        </button>
      ) : null}

      <button
        type="button"
        className={`botcito-fab ${open ? "is-open" : ""}`}
        onClick={toggleOpen}
        aria-label={open ? "Cerrar Botcito" : "Abrir asistente Botcito"}
        aria-expanded={open}
      >
        {store.christmasMode !== false ? <SantaHatBadge variant="bot" /> : null}
        <img src={botcitoAvatar} alt="Botcito" />
        {!open ? <span className="botcito-fab__badge">AI</span> : null}
      </button>
    </div>
  )
}
