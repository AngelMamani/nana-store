import { useEffect, useState, type ReactNode } from "react"
import { DEFAULT_STORE_LOGO } from "../../domain/catalog/store-media.ts"
import { container } from "../../infrastructure/composition/container.ts"
import { CatalogContext } from "./catalog-context.ts"

function syncFavicon(href: string) {
  const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (iconLink) {
    iconLink.href = href
  }
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const stop = container.subscribeCatalog(() => setVersion((value) => value + 1))
    void container.hydrateCatalog().catch(() => undefined)
    return stop
  }, [])

  const logo = container.getStore().logo

  useEffect(() => {
    if (!logo || logo === DEFAULT_STORE_LOGO) {
      syncFavicon(DEFAULT_STORE_LOGO)
      return
    }
    let cancelled = false
    const probe = new Image()
    probe.onload = () => {
      if (!cancelled) syncFavicon(logo)
    }
    probe.onerror = () => {
      if (!cancelled) syncFavicon(DEFAULT_STORE_LOGO)
    }
    probe.src = logo
    return () => {
      cancelled = true
    }
  }, [logo])

  return <CatalogContext.Provider value={version}>{children}</CatalogContext.Provider>
}
