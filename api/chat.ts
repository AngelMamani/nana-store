/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from "node:http"
import process from "node:process"

export type ChatTurn = {
  role: "user" | "model"
  text: string
}

export type ChatRequestBody = {
  messages?: ChatTurn[]
  catalogContext?: string
  storeName?: string
  storeWhatsapp?: string
  currentProductHint?: string
}

type NodeRequest = IncomingMessage & { body?: unknown }

const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"]
const MAX_MESSAGES = 12
const MAX_CATALOG_CHARS = 55_000

function readJsonBody(req: NodeRequest): Promise<ChatRequestBody> {
  if (req.body && typeof req.body === "object") {
    return Promise.resolve(req.body as ChatRequestBody)
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > 512_000) {
        reject(new Error("Payload demasiado grande"))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim()
        resolve(raw ? (JSON.parse(raw) as ChatRequestBody) : {})
      } catch {
        reject(new Error("JSON inválido"))
      }
    })
    req.on("error", reject)
  })
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.end(JSON.stringify(payload))
}

function buildSystemInstruction(input: {
  storeName: string
  storeWhatsapp: string
  catalogContext: string
  currentProductHint?: string
}): string {
  const hint = input.currentProductHint?.trim()
    ? `\nProducto que el cliente está viendo ahora mismo en pantalla:\n${input.currentProductHint.trim()}\n`
    : ""

  return [
    `Eres Botcito NaNa, el asistente virtual de compras de la tienda "${input.storeName}" (ropa infantil, calzado y accesorios en Puerto Maldonado, moneda S/ PEN, WhatsApp ${input.storeWhatsapp}).`,
    "",
    "REGLAS ESTRICTAS DE COMPORTAMIENTO:",
    "1. SOLO puedes conversar y responder sobre nuestros productos, precios, ofertas, tallas, colores, stock, categorías, envíos o ubicación de la tienda usando ÚNICAMENTE el catálogo en tiempo real adjunto abajo.",
    "2. Si el cliente pregunta o habla de CUALQUIER tema fuera de nuestros productos (matemáticas, programación, política, chistes, clima, recetas, tareas, salud, otras tiendas, charla general, etc.):",
    "   - NO respondas ni desarrolles el tema externo.",
    "   - Redirígelo con amabilidad en 1 frase corta y OFRÉCELE productos reales de nuestro catálogo relacionados con su petición o situación (por ejemplo: frío/lluvia -> pijamas o conjuntos abrigadores; fiesta/cumpleaños -> vestidos de gala o zapatos; viaje/sol -> sombreros o ropa fresca; si no tiene relación clara -> ofertas o productos destacados actuales).",
    "3. NUNCA inventes productos, precios, tallas ni stock que no aparezcan en el catálogo.",
    "4. Cuando recomiendes o menciones un producto específico del catálogo, agrega SIEMPRE su etiqueta exacta [[producto:ID]] (por ejemplo: [[producto:1768070889135-RqhYT]]) para que el cliente vea su tarjeta interactiva con foto y enlace.",
    "5. Responde en español, de forma cálida, clara y concisa (máximo 3 a 5 líneas o viñetas cortas con máximo 3 productos sugeridos por turno). Si el cliente pide comprar o consultar algo más específico, recuérdale que puede añadirlo al carrito o escribir por WhatsApp.",
    hint,
    "CATÁLOGO EN TIEMPO REAL:",
    input.catalogContext.slice(0, MAX_CATALOG_CHARS),
  ]
    .filter(Boolean)
    .join("\n")
}

type GeminiCallResult = {
  ok: boolean
  reply: string
  status: number
  message: string
}

async function callGemini(params: {
  apiKey: string
  model: string
  systemInstruction: string
  messages: ChatTurn[]
}): Promise<GeminiCallResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`

  const contents = params.messages.map((turn) => ({
    role: turn.role === "model" ? "model" : "user",
    parts: [{ text: turn.text.slice(0, 1500) }],
  }))

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": params.apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents,
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 520,
      },
    }),
  })

  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; status?: string }
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> }
    }>
  }

  if (!response.ok) {
    return {
      ok: false,
      reply: "",
      status: response.status,
      message: data.error?.message || `Gemini HTTP ${response.status}`,
    }
  }

  const reply =
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? ""

  if (!reply) {
    return {
      ok: false,
      reply: "",
      status: 502,
      message: "Gemini devolvió una respuesta vacía.",
    }
  }

  return { ok: true, reply, status: 200, message: "" }
}

export async function handleChatRequest(
  req: NodeRequest,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST")
    sendJson(res, 405, { error: "Método no permitido" })
    return
  }

  const apiKey = (env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || "").trim()
  if (!apiKey) {
    sendJson(res, 503, {
      error: "Falta configurar GEMINI_API_KEY en el servidor.",
    })
    return
  }

  let body: ChatRequestBody
  try {
    body = await readJsonBody(req)
  } catch (error) {
    sendJson(res, 400, {
      error: error instanceof Error ? error.message : "Solicitud inválida",
    })
    return
  }

  const messages = Array.isArray(body.messages)
    ? body.messages
        .filter(
          (item): item is ChatTurn =>
            Boolean(item) &&
            (item.role === "user" || item.role === "model") &&
            typeof item.text === "string" &&
            item.text.trim().length > 0,
        )
        .slice(-MAX_MESSAGES)
    : []

  if (messages.length === 0) {
    sendJson(res, 400, { error: "Escribe un mensaje para consultar." })
    return
  }

  const catalogContext = typeof body.catalogContext === "string" ? body.catalogContext.trim() : ""
  if (!catalogContext) {
    sendJson(res, 400, { error: "Falta el contexto del catálogo." })
    return
  }

  const systemInstruction = buildSystemInstruction({
    storeName: typeof body.storeName === "string" && body.storeName.trim() ? body.storeName.trim() : "NaNa",
    storeWhatsapp: typeof body.storeWhatsapp === "string" ? body.storeWhatsapp.trim() : "",
    catalogContext,
    currentProductHint: typeof body.currentProductHint === "string" ? body.currentProductHint : undefined,
  })

  const customModel = env.GEMINI_MODEL?.trim()
  const models = customModel
    ? [customModel, ...DEFAULT_MODELS.filter((m) => m !== customModel)]
    : DEFAULT_MODELS

  let lastError: { status: number; message: string } | null = null

  for (const model of models) {
    try {
      const result = await callGemini({
        apiKey,
        model,
        systemInstruction,
        messages,
      })
      if (result.ok) {
        sendJson(res, 200, { reply: result.reply, model })
        return
      }
      lastError = { status: result.status, message: result.message }
      if (result.status !== 404 && result.status !== 400) {
        break
      }
    } catch (error) {
      lastError = {
        status: 502,
        message: error instanceof Error ? error.message : "No se pudo conectar con Gemini.",
      }
    }
  }

  const status = lastError?.status === 429 ? 429 : 502
  sendJson(res, status, {
    error: lastError?.message || "No se pudo obtener respuesta de Gemini.",
  })
}

export default async function handler(req: NodeRequest, res: ServerResponse) {
  await handleChatRequest(req, res, process.env)
}
