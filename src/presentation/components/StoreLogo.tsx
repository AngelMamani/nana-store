import { useState } from "react"
import { DEFAULT_STORE_LOGO } from "../../domain/catalog/store-media.ts"

type StoreLogoProps = {
  src?: string | null
  alt?: string
  className?: string
}

export function StoreLogo({ src, alt = "", className }: StoreLogoProps) {
  const normalized = src?.trim() ? src.trim() : DEFAULT_STORE_LOGO
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const resolved = failedUrl === normalized ? DEFAULT_STORE_LOGO : normalized

  return (
    <img
      src={resolved}
      alt={alt}
      className={className}
      onError={() => {
        if (resolved !== DEFAULT_STORE_LOGO) {
          setFailedUrl(normalized)
        }
      }}
    />
  )
}
