import type { CSSProperties } from "react"

type Snowflake = {
  id: number
  left: number
  size: number
  duration: number
  delay: number
  sway: number
  opacity: number
  kind: "crystal" | "dot"
  tone: "ice" | "rose" | "snow"
  desktopOnly: boolean
}

const FLAKES: Snowflake[] = Array.from({ length: 28 }, (_, i) => {
  const seedA = ((i * 37 + 13) % 97) / 97
  const seedB = ((i * 53 + 29) % 89) / 89
  const seedC = ((i * 71 + 7) % 83) / 83
  const tones: Snowflake["tone"][] = ["ice", "snow", "rose"]
  return {
    id: i,
    left: Math.round((i / 28) * 96 + seedA * 4),
    size: i % 3 === 0 ? 13 + Math.round(seedB * 5) : 5 + Math.round(seedB * 4),
    duration: Number((10 + seedC * 9).toFixed(2)),
    delay: Number((-(seedA * 18)).toFixed(2)),
    sway: Math.round((seedB - 0.5) * 44),
    opacity: Number((0.42 + seedC * 0.36).toFixed(2)),
    kind: i % 3 === 0 ? "crystal" : "dot",
    tone: tones[i % tones.length],
    desktopOnly: i % 2 === 1,
  }
})

export function SnowfallOverlay() {
  return (
    <div className="snowfall" aria-hidden="true">
      {FLAKES.map((flake) => {
        const style = {
          left: `${flake.left}%`,
          "--snow-size": `${flake.size}px`,
          "--snow-duration": `${flake.duration}s`,
          "--snow-delay": `${flake.delay}s`,
          "--snow-sway": `${flake.sway}px`,
          "--snow-opacity": flake.opacity,
        } as CSSProperties

        return (
          <span
            key={flake.id}
            className={`snowfall__flake is-${flake.kind} is-${flake.tone} ${
              flake.desktopOnly ? "is-desktop-only" : ""
            }`}
            style={style}
          >
            {flake.kind === "crystal" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M12 2v20M3.34 7l17.32 10M20.66 7 3.34 17" />
                <path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2M4.3 10.4l2.9-.4-.4-2.9M19.7 13.6l-2.9.4.4 2.9M16.8 7.1l-.4 2.9 2.9.4M7.2 16.9l.4-2.9-2.9-.4" />
              </svg>
            ) : null}
          </span>
        )
      })}
    </div>
  )
}
