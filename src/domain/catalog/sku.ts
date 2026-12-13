import type { Product, ProductVariant } from "./entities.ts"
import { codeKey, fold } from "./search.ts"
import { variantOptionKey } from "./variants.ts"

export type SkuLabel = {
  key: string
  code: string
  printCode: string
  caption: string
  size: string | null
  color: string | null
}

function token(value: string, max: number) {
  const clean = fold(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
  return clean.slice(0, max)
}

const MAX_BARCODE = 28

export function categoryToken(name: string) {
  const key = fold(name)
  const baby = key.includes("bebe")
  const girl = key.includes("nina")
  const boy = key.includes("nino")
  if (baby && girl) return "BEBENINA"
  if (baby && boy) return "BEBENINO"
  if (girl) return "NINA"
  if (boy) return "NINO"
  return token(name, 16) || "GEN"
}

function printMark(category: string) {
  if (category === "BEBENINA") return "BNA"
  if (category === "BEBENINO") return "BNO"
  if (category === "NINA") return "NNA"
  if (category === "NINO") return "NNO"
  return category.slice(0, 3) || "GEN"
}

function printCodeFor(category: string, nameToken: string, size: string | null, color: string | null) {
  const parts = [printMark(category), nameToken.slice(0, 4)]
  if (size) parts.push(token(size, 4) || "T")
  if (color) parts.push(token(color, 3) || "C")
  return parts.join("-")
}

function fitSku(category: string, name: string, sizes: string[], colors: string[]) {
  let nameToken = token(name, 14)
  let sizeCap = 6
  let colorCap = 8
  const longest = () => {
    const sizeLen = sizes.length ? Math.max(...sizes.map((item) => (token(item, sizeCap) || "T").length)) : 0
    const colorLen = colors.length ? Math.max(...colors.map((item) => (token(item, colorCap) || "C").length)) : 0
    return category.length + 1 + nameToken.length + (sizeLen ? sizeLen + 1 : 0) + (colorLen ? colorLen + 1 : 0)
  }
  while (longest() > MAX_BARCODE && nameToken.length > 4) nameToken = nameToken.slice(0, -1)
  while (longest() > MAX_BARCODE && colorCap > 3) colorCap -= 1
  while (longest() > MAX_BARCODE && sizeCap > 1) sizeCap -= 1
  return { nameToken, sizeCap, colorCap }
}

export function collectTakenCodes(products: Product[], exceptId?: string) {
  const taken = new Set<string>()
  for (const product of products) {
    if (product.id === exceptId) continue
    if (product.code) taken.add(fold(product.code))
    for (const variant of product.variants) {
      if (variant.code) taken.add(fold(variant.code))
      if (variant.printCode) taken.add(fold(variant.printCode))
    }
  }
  return taken
}

function makeUniqueCode(base: string, used: Set<string>, taken: Set<string>): string {
  let candidate = base
  let index = 2
  while (used.has(fold(candidate)) || taken.has(fold(candidate))) {
    candidate = `${base}-${index}`
    index += 1
  }
  used.add(fold(candidate))
  return candidate
}

export function buildProductSkus(input: {
  categoryName: string
  productName: string
  sizes: string[]
  colors: string[]
  taken: Set<string>
}): { model: string; labels: SkuLabel[] } | null {
  const name = token(input.productName, 14)
  if (!name) return null
  const sizes = [...new Set(input.sizes.map((item) => item.trim()).filter(Boolean))]
  const colors = [...new Set(input.colors.map((item) => item.trim()).filter(Boolean))]
  if (!sizes.length && !colors.length) return null
  const category = categoryToken(input.categoryName)
  const sizeList = sizes.length ? sizes : [null]
  const colorList = colors.length ? colors : [null]
  const fitted = fitSku(category, name, sizes, colors)

  let attempt = 1
  while (attempt <= 999) {
    const suffix = attempt === 1 ? "" : String(attempt)
    const nameToken = suffix
      ? `${fitted.nameToken.slice(0, Math.max(3, fitted.nameToken.length - suffix.length))}${suffix}`
      : fitted.nameToken
    const model = `${category}-${nameToken}`
    if (input.taken.has(fold(model))) {
      attempt += 1
      continue
    }

    const used = new Set<string>([fold(model)])
    const labels: SkuLabel[] = []
    for (const color of colorList) {
      for (const size of sizeList) {
        const parts = [model]
        if (size) parts.push(token(size, fitted.sizeCap) || "T")
        if (color) parts.push(token(color, fitted.colorCap) || "C")
        const options = [
          ...(color ? [{ name: "Color", title: color }] : []),
          ...(size ? [{ name: "Tamaño", title: size }] : []),
        ]
        const caption = [size, color].filter(Boolean).join(" · ")
        const code = makeUniqueCode(parts.join("-"), used, input.taken)
        const printCode = makeUniqueCode(
          printCodeFor(category, nameToken, size, color),
          used,
          input.taken,
        )
        labels.push({
          key: variantOptionKey(options),
          code,
          printCode,
          caption,
          size,
          color,
        })
      }
    }
    return { model, labels }
  }
  return null
}

export function findCatalogSku(products: Product[], code: string): { product: Product; variant: ProductVariant | null } | null {
  const needle = codeKey(code)
  if (needle.length < 4) return null
  for (const product of products) {
    const variant = product.variants.find((item) => codeKey(item.code ?? "") === needle || codeKey(item.printCode ?? "") === needle)
    if (variant) return { product, variant }
    if (codeKey(product.code ?? "") === needle) return { product, variant: null }
  }
  return null
}
