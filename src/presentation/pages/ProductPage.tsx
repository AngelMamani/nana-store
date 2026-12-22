import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import type { Product } from "../../domain/catalog/entities.ts"
import { formatPen } from "../../domain/catalog/money.ts"
import {
  defaultSelection,
  findVariant,
  isOptionAvailable,
  isPurchasable,
  selectedCompareAt,
  selectedImage,
  selectedUnitPrice,
  selectionComplete,
  summarizePrice,
} from "../../domain/catalog/pricing.ts"
import { suggestRelatedProducts } from "../../domain/catalog/search.ts"
import { buildProductInterestMessage } from "../../domain/ordering/whatsapp-order.ts"
import { container } from "../../infrastructure/composition/container.ts"
import { useAuth } from "../auth/auth-context.ts"
import { useCatalog } from "../catalog/catalog-context.ts"
import { useCart } from "../cart/cart-context.ts"
import { ProductCarousel } from "../components/ProductCarousel.tsx"
import { ChevronLeftIcon, ChevronRightIcon } from "../components/Icons.tsx"
import { ShareMenu } from "../components/ShareMenu.tsx"

function ProductDetail({ product }: { product: Product }) {
  const navigate = useNavigate()
  const store = container.getStore()
  const cart = useCart()
  const auth = useAuth()
  const [selection, setSelection] = useState(() => defaultSelection(product))
  const [quantity, setQuantity] = useState(1)
  const [photo, setPhoto] = useState<string | null>(product.image)
  const [showVideo, setShowVideo] = useState(Boolean(product.video))
  const [notice, setNotice] = useState("")
  const touchStartX = useRef<number | null>(null)

  const related = useMemo(
    () => suggestRelatedProducts(container.listProducts(), product),
    [product],
  )

  useEffect(() => {
    document.title = `${product.name} · ${store.name}`
    window.scrollTo(0, 0)
  }, [product.name, store.name])

  useEffect(() => {
    container.analytics.trackProductView(product)
  }, [product])

  const thumbs = useMemo(
    () => [
      ...new Set(
        [
          product.image,
          ...product.gallery,
          ...product.variations.flatMap((variation) => variation.options.map((option) => option.image)),
        ].filter((image): image is string => Boolean(image)),
      ),
    ],
    [product],
  )

  const categoryName = container.listCategories().find((category) => category.id === product.categoryId)?.name
  const variant = findVariant(product, selection)
  const summary = summarizePrice(product)
  const needsChoice = !selectionComplete(product, selection)
  const ready = isPurchasable(product, selection)
  const price = needsChoice ? summary.amount : selectedUnitPrice(product, selection)
  const compareAt = needsChoice ? null : selectedCompareAt(product, selection)
  const stockLimit = variant?.stock ?? null
  const activePhoto = photo ?? selectedImage(product, selection)
  const showingVideo = Boolean(product.video) && showVideo
  const activePhotoIndex = activePhoto ? Math.max(0, thumbs.indexOf(activePhoto)) : 0
  const canSlide = thumbs.length > 1

  function stepPhoto(delta: number) {
    if (thumbs.length === 0) return
    if (showingVideo) {
      setShowVideo(false)
      setPhoto(delta > 0 ? thumbs[0] : thumbs[thumbs.length - 1])
      return
    }
    const nextIndex = (activePhotoIndex + delta + thumbs.length) % thumbs.length
    setPhoto(thumbs[nextIndex])
  }
  const interest = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(buildProductInterestMessage(product.name, auth.customer?.name))}`

  function choose(name: string, title: string) {
    const next: Record<string, string> = { [name]: title }
    for (const [otherName, otherTitle] of Object.entries(selection)) {
      if (otherName === name) continue
      if (isOptionAvailable(product, next, otherName, otherTitle)) {
        next[otherName] = otherTitle
      }
    }
    const nextVariant = findVariant(product, next)
    if (nextVariant?.stock !== null && nextVariant?.stock !== undefined && nextVariant.stock > 0) {
      setQuantity((current) => Math.min(current, nextVariant.stock!))
    }
    setSelection(next)
    setPhoto(selectedImage(product, next))
    setShowVideo(false)
    setNotice("")
  }

  function addToCart() {
    if (!ready) {
      setNotice(needsChoice ? "Elige una opción para continuar." : "Esta opción no está disponible.")
      return
    }
    cart.addLine({
      productId: product.id,
      variantId: variant?.id ?? null,
      name: product.name,
      image: selectedImage(product, selection),
      options: Object.entries(selection).map(([name, title]) => ({ name, title })),
      unitPrice: selectedUnitPrice(product, selection),
      unitCost: product.cost ?? null,
      quantity,
    })
    container.analytics.trackProductCartAdd(product)
  }

  return (
    <article className="product">
      <button className="back" type="button" onClick={() => navigate(-1)}>
        Volver
      </button>
      <div className="product__layout">
        <div className="gallery">
          <div
            className="gallery__main"
            onTouchStart={(event) => {
              touchStartX.current = event.touches[0]?.clientX ?? null
            }}
            onTouchEnd={(event) => {
              const start = touchStartX.current
              touchStartX.current = null
              if (start === null || (!canSlide && !product.video)) return
              const delta = event.changedTouches[0].clientX - start
              if (delta < -40) stepPhoto(1)
              if (delta > 40) stepPhoto(-1)
            }}
          >
            {showingVideo ? (
              <video src={product.video ?? undefined} controls playsInline preload="metadata" poster={activePhoto ?? undefined} />
            ) : activePhoto ? (
              <img src={activePhoto} alt={product.name} />
            ) : (
              <span>NaNa</span>
            )}
            {canSlide && !showingVideo ? (
              <>
                <button
                  type="button"
                  className="gallery__nav is-prev"
                  aria-label="Foto anterior"
                  onClick={() => stepPhoto(-1)}
                >
                  <ChevronLeftIcon />
                </button>
                <button
                  type="button"
                  className="gallery__nav is-next"
                  aria-label="Foto siguiente"
                  onClick={() => stepPhoto(1)}
                >
                  <ChevronRightIcon />
                </button>
                <span className="gallery__counter" aria-hidden="true">
                  {activePhotoIndex + 1} / {thumbs.length}
                </span>
              </>
            ) : null}
          </div>
          {(product.video || thumbs.length > 1) && (
            <div className="gallery__thumbs">
              {product.video ? (
                <button
                  type="button"
                  className={`gallery__thumb-video ${showingVideo ? "is-active" : ""}`}
                  onClick={() => setShowVideo(true)}
                >
                  <video src={product.video} muted playsInline preload="metadata" />
                  <em>Video</em>
                </button>
              ) : null}
              {thumbs.map((image) => (
                <button
                  key={image}
                  type="button"
                  className={!showingVideo && image === activePhoto ? "is-active" : ""}
                  onClick={() => {
                    setShowVideo(false)
                    setPhoto(image)
                  }}
                >
                  <img src={image} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="product__info">
          {categoryName && <p className="eyebrow">{categoryName}</p>}
          <h1>{product.name}</h1>
          {product.code && <p className="code">Cod: {product.code}</p>}
          {product.variations.map((variation) => (
            <fieldset key={variation.id}>
              <legend>{variation.name}</legend>
              <div className="options">
                {variation.options.map((option) => {
                  const available = isOptionAvailable(product, selection, variation.name, option.title)
                  const selected = selection[variation.name] === option.title
                  return (
                    <button
                      key={option.title}
                      type="button"
                      className={`option ${selected ? "is-selected" : ""}`}
                      disabled={!available}
                      onClick={() => choose(variation.name, option.title)}
                    >
                      {option.image && <img src={option.image} alt="" />}
                      <span>{option.title}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ))}
          <p className="product__price">
            {needsChoice && summary.from ? <span>A partir de </span> : null}
            {formatPen(price)}
            {compareAt !== null && <s>{formatPen(compareAt)}</s>}
          </p>
          <div className="buy">
            <div className="qty">
              <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Menos">
                −
              </button>
              <span>{quantity}</span>
              <button
                type="button"
                aria-label="Más"
                onClick={() =>
                  setQuantity((value) => (stockLimit === null ? value + 1 : Math.min(stockLimit, value + 1)))
                }
              >
                +
              </button>
            </div>
            <button className="btn" type="button" onClick={addToCart} disabled={!ready && !needsChoice}>
              {needsChoice ? "Elige talla o color" : ready ? "Añadir al carrito" : "Sin stock"}
            </button>
          </div>
          {notice && <p className="notice">{notice}</p>}
          {product.description && (
            <section className="description">
              <h2>Descripción</h2>
              <p>{product.description}</p>
            </section>
          )}
          <div className="product__share-actions">
            <a
              className="btn btn--whatsapp"
              href={interest}
              target="_blank"
              rel="noreferrer"
              onClick={() => container.analytics.trackProductWhatsapp(product)}
            >
              Preguntas sobre el producto por WhatsApp
            </a>
            <ShareMenu
              variant="pill"
              label="Compartir producto"
              title={`${product.name} · ${store.name}`}
              description={`Mira "${product.name}" en ${store.name} a ${formatPen(price)}.`}
              image={activePhoto}
            />
          </div>
        </div>
      </div>
      {related.length > 0 ? (
        <section className="home-section product-related" aria-label="Sugerencias">
          <header>
            <div>
              <h2>Quizá también te guste</h2>
              <p>
                {categoryName
                  ? `Más prendas de ${categoryName} y parecidas a esta.`
                  : "Otras prendas que pueden ir con esta."}
              </p>
            </div>
          </header>
          <ProductCarousel products={related} />
        </section>
      ) : null}
    </article>
  )
}

export function ProductPage() {
  useCatalog()
  const { productId = "" } = useParams()
  const product = container.getProductById(productId)

  if (!product) {
    return (
      <div className="page empty-state">
        <h1>Producto no encontrado</h1>
        <p>Asegúrate de que la dirección sea correcta o vuelve al catálogo.</p>
        <Link to="/">Ir al inicio</Link>
      </div>
    )
  }

  return <ProductDetail key={product.id} product={product} />
}
