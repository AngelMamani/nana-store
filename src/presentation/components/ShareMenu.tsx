import { useEffect, useState } from "react"
import type { ShareNetwork } from "../../domain/analytics/entities.ts"
import { container } from "../../infrastructure/composition/container.ts"
import {
  CheckIcon,
  CloseIcon,
  FacebookIcon,
  InstagramIcon,
  LinkCopyIcon,
  ShareIcon,
  TelegramIcon,
  TikTokIcon,
  WhatsAppIcon,
  XSocialIcon,
} from "./Icons.tsx"

type ShareMenuProps = {
  title?: string
  description?: string
  url?: string
  image?: string | null
  variant?: "toolbar" | "pill" | "inline"
  label?: string
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fallback below */
  }
  try {
    const el = document.createElement("textarea")
    el.value = text
    el.style.position = "fixed"
    el.style.opacity = "0"
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

export function ShareMenu({
  title,
  description,
  url,
  image,
  variant = "toolbar",
  label = "Compartir",
}: ShareMenuProps) {
  const store = container.getStore()
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [copied, setCopied] = useState(false)

  const shareUrl =
    url ||
    (typeof window !== "undefined" ? window.location.href : "https://nana-store-two.vercel.app")
  const shareTitle = title || `${store.name} · Catálogo infantil`
  const shareText =
    description ||
    `Mira ${store.name}: ropa infantil, vestidos, calzado y accesorios en Puerto Maldonado.`
  const previewImage = image ?? store.logo

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open])

  function flashFeedback(msg: string) {
    setFeedback(msg)
    window.setTimeout(() => setFeedback(""), 3500)
  }

  async function handleCopy(network: ShareNetwork = "copy", customNotice?: string) {
    const ok = await copyText(shareUrl)
    if (ok) {
      container.analytics.trackShare(network)
      setCopied(true)
      flashFeedback(customNotice || "¡Enlace copiado al portapapeles!")
      window.setTimeout(() => setCopied(false), 2600)
      return
    }
    flashFeedback("Copia el enlace desde la barra superior.")
  }

  function openExternal(network: ShareNetwork, targetUrl: string) {
    container.analytics.trackShare(network)
    window.open(targetUrl, "_blank", "noopener,noreferrer")
  }

  async function handleCopyAndOpen(network: "instagram" | "tiktok", appUrl: string, name: string) {
    await handleCopy(
      network,
      `¡Enlace copiado! Pégalo en tu historia, bio o mensaje de ${name}.`,
    )
    window.open(appUrl, "_blank", "noopener,noreferrer")
  }

  async function handleNativeShare() {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl,
      })
      container.analytics.trackShare("native")
    } catch {
      /* user cancelled */
    }
  }

  const encodedUrl = encodeURIComponent(shareUrl)
  const encodedText = encodeURIComponent(`${shareText} ${shareUrl}`)
  const encodedTitle = encodeURIComponent(shareText)

  const networks = (
    <div className="share-grid">
      <button
        type="button"
        className="share-chip is-whatsapp"
        onClick={() => openExternal("whatsapp", `https://wa.me/?text=${encodedText}`)}
      >
        <span className="share-chip__logo">
          <WhatsAppIcon />
        </span>
        <span>WhatsApp</span>
      </button>

      <button
        type="button"
        className="share-chip is-facebook"
        onClick={() =>
          openExternal("facebook", `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`)
        }
      >
        <span className="share-chip__logo">
          <FacebookIcon />
        </span>
        <span>Facebook</span>
      </button>

      <button
        type="button"
        className="share-chip is-instagram"
        onClick={() => void handleCopyAndOpen("instagram", "https://www.instagram.com/", "Instagram")}
      >
        <span className="share-chip__logo">
          <InstagramIcon />
        </span>
        <span>Instagram</span>
      </button>

      <button
        type="button"
        className="share-chip is-tiktok"
        onClick={() => void handleCopyAndOpen("tiktok", "https://www.tiktok.com/", "TikTok")}
      >
        <span className="share-chip__logo">
          <TikTokIcon />
        </span>
        <span>TikTok</span>
      </button>

      <button
        type="button"
        className="share-chip is-telegram"
        onClick={() =>
          openExternal("telegram", `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`)
        }
      >
        <span className="share-chip__logo">
          <TelegramIcon />
        </span>
        <span>Telegram</span>
      </button>

      <button
        type="button"
        className="share-chip is-x"
        onClick={() =>
          openExternal("x", `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`)
        }
      >
        <span className="share-chip__logo">
          <XSocialIcon />
        </span>
        <span>X</span>
      </button>
    </div>
  )

  if (variant === "inline") {
    return (
      <div className="share-inline">
        <div className="share-inline__head">
          <div>
            <strong>Compartir tienda</strong>
            <p>Envía nuestro catálogo a tus familiares o en tus redes sociales</p>
          </div>
          <button
            type="button"
            className={`share-copy-btn ${copied ? "is-copied" : ""}`}
            onClick={() => void handleCopy("copy")}
          >
            {copied ? <CheckIcon /> : <LinkCopyIcon />}
            <span>{copied ? "Copiado" : "Copiar enlace"}</span>
          </button>
        </div>
        {networks}
        {feedback ? <p className="share-feedback">{feedback}</p> : null}
      </div>
    )
  }

  return (
    <>
      {variant === "toolbar" ? (
        <button
          type="button"
          className="toolbar-btn share-trigger-icon"
          aria-label="Compartir tienda en redes sociales"
          title="Compartir tienda"
          onClick={() => setOpen(true)}
        >
          <ShareIcon />
        </button>
      ) : (
        <button
          type="button"
          className="share-pill-btn"
          onClick={() => setOpen(true)}
        >
          <ShareIcon />
          <span>{label}</span>
        </button>
      )}

      {open ? (
        <div
          className="share-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Compartir en redes sociales"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <div className="share-modal">
            <header className="share-modal__head">
              <div>
                <p className="share-modal__kicker">Comparte nuestra tienda</p>
                <h2>{shareTitle}</h2>
              </div>
              <button
                type="button"
                className="share-modal__close"
                onClick={() => setOpen(false)}
                aria-label="Cerrar menú para compartir"
              >
                <CloseIcon />
              </button>
            </header>

            <div className="share-modal__preview">
              {previewImage ? <img src={previewImage} alt="" /> : <span className="share-modal__ph">NaNa</span>}
              <div>
                <strong>{store.name}</strong>
                <span>{shareUrl}</span>
              </div>
            </div>

            {networks}

            <div className="share-modal__url-row">
              <input type="text" readOnly value={shareUrl} aria-label="Enlace de la página" />
              <button
                type="button"
                className={`share-copy-btn ${copied ? "is-copied" : ""}`}
                onClick={() => void handleCopy("copy")}
              >
                {copied ? <CheckIcon /> : <LinkCopyIcon />}
                <span>{copied ? "¡Copiado!" : "Copiar"}</span>
              </button>
            </div>

            {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
              <button type="button" className="share-native-btn" onClick={() => void handleNativeShare()}>
                <ShareIcon />
                <span>Más opciones de tu dispositivo</span>
              </button>
            ) : null}

            {feedback ? <p className="share-feedback">{feedback}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  )
}
