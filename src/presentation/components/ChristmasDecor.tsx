import { useState } from "react"
import { Link } from "react-router-dom"
import type { Category } from "../../domain/catalog/entities.ts"

const RIBBON_DISMISS_KEY = "nana-store.xmas-ribbon-hidden"

export function SantaHatBadge({ variant = "logo" }: { variant?: "logo" | "bot" }) {
  return (
    <svg
      className={`xmas-hat is-${variant}`}
      viewBox="0 0 40 32"
      aria-hidden="true"
    >
      <path
        d="M8 22C9 11 17 4 28 5c2.5.2 4.8 1.5 5.6 3.7.5 1.4-.4 2.9-1.9 3.1-3.3.4-5.4 2.2-6.5 5.4L28 22H8Z"
        fill="#e11d48"
      />
      <path
        d="M12 20c1.2-7.5 7.2-12.5 15-12.5"
        fill="none"
        stroke="#fb7185"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
      <rect x="4" y="20" width="26" height="6.5" rx="3.25" fill="#ffffff" stroke="#f1e4eb" strokeWidth="1" />
      <circle cx="33.5" cy="10.5" r="4.2" fill="#ffffff" stroke="#f1e4eb" strokeWidth="1" />
    </svg>
  )
}

export function ChristmasLightsGarland() {
  const bulbs = [
    { x: 40, y: 11, color: "gold", group: "a" },
    { x: 110, y: 14, color: "rose", group: "b" },
    { x: 180, y: 11, color: "mint", group: "a" },
    { x: 250, y: 14, color: "ice", group: "b" },
    { x: 320, y: 11, color: "gold", group: "a" },
    { x: 390, y: 14, color: "rose", group: "b" },
    { x: 460, y: 11, color: "mint", group: "a" },
    { x: 530, y: 14, color: "ice", group: "b" },
    { x: 600, y: 11, color: "gold", group: "a" },
    { x: 670, y: 14, color: "rose", group: "b" },
    { x: 740, y: 11, color: "mint", group: "a" },
    { x: 810, y: 14, color: "ice", group: "b" },
    { x: 880, y: 11, color: "gold", group: "a" },
    { x: 950, y: 14, color: "rose", group: "b" },
    { x: 1020, y: 11, color: "mint", group: "a" },
    { x: 1090, y: 14, color: "ice", group: "b" },
    { x: 1160, y: 11, color: "gold", group: "a" },
  ]

  return (
    <div className="xmas-garland" aria-hidden="true">
      <svg viewBox="0 0 1200 22" preserveAspectRatio="none">
        <path
          d="M0 3 Q 75 15, 150 4 T 300 4 T 450 4 T 600 4 T 750 4 T 900 4 T 1050 4 T 1200 4"
          fill="none"
          stroke="rgba(109, 100, 114, 0.25)"
          strokeWidth="1.2"
        />
        {bulbs.map((bulb) => (
          <g key={bulb.x}>
            <rect x={bulb.x - 1.5} y={bulb.y - 4} width="3" height="3" rx="0.8" fill="#6d6472" opacity="0.55" />
            <circle
              cx={bulb.x}
              cy={bulb.y + 1}
              r="3.4"
              className={`xmas-bulb is-${bulb.color} is-group-${bulb.group}`}
            />
          </g>
        ))}
      </svg>
    </div>
  )
}

export function ChristmasRibbonBanner({ categories }: { categories: Category[] }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(RIBBON_DISMISS_KEY) === "1"
    } catch {
      return false
    }
  })

  if (hidden) return null

  const gala = categories.find((c) => c.slug === "vestidos-de-gala") ?? categories.find((c) => c.slug === "vestidos")
  const target = gala ? `/c/${gala.slug}` : "/buscar?q=vestido"

  return (
    <div className="xmas-ribbon" role="region" aria-label="Especial Navidad">
      <div className="xmas-ribbon__inner">
        <span className="xmas-ribbon__spark" aria-hidden="true">✦</span>
        <p>
          <strong>Especial Navidad NaNa</strong> · Vestidos de gala y outfits para Nochebuena
        </p>
        <Link to={target} className="xmas-ribbon__cta">
          Ver colección →
        </Link>
        <button
          type="button"
          className="xmas-ribbon__close"
          aria-label="Ocultar aviso navideño"
          onClick={() => {
            setHidden(true)
            try {
              sessionStorage.setItem(RIBBON_DISMISS_KEY, "1")
            } catch {
              /* ignore */
            }
          }}
        >
          ×
        </button>
      </div>
    </div>
  )
}

export function ChristmasFooterTrim() {
  const pines = [60, 210, 420, 620, 840, 1060, 1155]
  const stars = [135, 315, 520, 730, 950]

  return (
    <div className="xmas-footer-trim" aria-hidden="true">
      <svg viewBox="0 0 1200 28" preserveAspectRatio="none">
        {pines.map((x) => (
          <g key={x} transform={`translate(${x}, 2)`}>
            <polygon points="10,2 2,16 18,16" fill="#d4e9dc" />
            <polygon points="10,7 0,22 20,22" fill="#bfe0cc" />
            <rect x="8.5" y="22" width="3" height="4" rx="1" fill="#d9b48f" />
          </g>
        ))}
        {stars.map((x) => (
          <path
            key={x}
            d={`M${x} 7 L${x + 2} 12 L${x + 7} 14 L${x + 2} 16 L${x} 21 L${x - 2} 16 L${x - 7} 14 L${x - 2} 12 Z`}
            fill="#f5c542"
            opacity="0.72"
          />
        ))}
      </svg>
    </div>
  )
}
