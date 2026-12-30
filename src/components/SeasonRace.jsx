import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { buildWrapped } from "../utils/wrapped"
import { headshotUrl, playerImageFallback } from "../utils/headshot"

// Season race: every player's Horsewide rank after each event of the
// season, drawn as a horse race up the track toward first place. Each
// player rides a galloping horse (their headshot is the rider), and the
// race replays from the first event when it scrolls into view.

const W = 1000
const LEFT = 70
const RIGHT = 190
const TOP = 70
const ROW = 46
const STEP_MS = 1100
const COLORS = [
  "#e63946", "#1a9fe0", "#2a9d8f", "#f4a261", "#8e44ad", "#e9c46a", "#06d6a0",
  "#ef476f", "#118ab2", "#ff7f11", "#7cb518", "#c77dff", "#00b4d8", "#d4a373",
]

const shortName = (name) => {
  const parts = name.split(" ")
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : name
}
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
const eventLabel = (name) => String(name || "")
  .replace(/^\d{4}\s+/, "")
  .replace(/^The\s+/i, "")
  .replace(/\s+(Open|Classic|Shootout|Cup|Challenge|Championship|Rundown|Masters|Pro-Am)$/i, "")
  .trim()

function Horse({ color, id, name, leader }) {
  return (
    <span className="sr-horse" style={{ "--sr-color": color }}>
      <span className="sr-rider">
        {leader && <span className="sr-crown" aria-hidden="true">👑</span>}
        <img src={headshotUrl(id)} alt={name} onError={playerImageFallback} />
      </span>
      <svg className="sr-horse-svg" viewBox="0 0 64 48" aria-hidden="true">
        <g className="sr-legs-back">
          <rect className="sr-leg sr-leg-a" x="16" y="29" width="3.4" height="16" rx="1.7" />
          <rect className="sr-leg sr-leg-b" x="21" y="29" width="3.4" height="16" rx="1.7" />
        </g>
        <g className="sr-legs-front">
          <rect className="sr-leg sr-leg-c" x="39" y="29" width="3.4" height="16" rx="1.7" />
          <rect className="sr-leg sr-leg-d" x="44" y="29" width="3.4" height="16" rx="1.7" />
        </g>
        <path className="sr-tail" d="M14 22 C5 22 3 30 5 38 C8 31 11 28 16 27 Z" />
        <ellipse className="sr-body" cx="30" cy="26" rx="17" ry="9" />
        <path className="sr-body" d="M41 23 L49 9 C52 6 57 7 59 10 L62 15 C62 17 60 18 58 17 L53 16 L48 28 Z" />
        <path className="sr-mane" d="M44 18 L50 8 L53 8 L47 20 Z" />
        <path className="sr-body" d="M51 9 L52 3 L55 8 Z" />
        <circle cx="56" cy="11" r="1.1" fill="#111" />
        <path className="sr-saddle" d="M24 17.5 C27 15.5 33 15.5 36 17.5 L35 22 L25 22 Z" />
      </svg>
    </span>
  )
}

function SeasonRace({ season, players, matchEntry, events }) {
  const data = useMemo(() => {
    if (!players.length || !matchEntry.length) return null
    try {
      return buildWrapped({ season, players, matchEntry, events, holeRows: [] })
    } catch (error) {
      console.error(error)
      return null
    }
  }, [season, players, matchEntry, events])

  const [progress, setProgress] = useState(0)
  const [focus, setFocus] = useState(null)
  const [runs, setRuns] = useState(0)
  const ref = useRef(null)
  const scrollRef = useRef(null)
  const started = useRef(false)

  const steps = data ? data.playedIds.length : 0
  const field = data ? data.standings.length : 0

  // Start the race once the chart is on screen (and again on Replay).
  useEffect(() => {
    if (!data || steps < 1) return undefined
    let frame
    let start
    const run = () => {
      const tick = (now) => {
        if (start === undefined) start = now
        const p = Math.min((now - start) / STEP_MS, steps - 1)
        setProgress(p)
        if (p < steps - 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    if (runs > 0 || started.current) {
      run()
      return () => cancelAnimationFrame(frame)
    }
    const el = ref.current
    if (!el || typeof IntersectionObserver === "undefined") {
      setProgress(steps - 1)
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !started.current) {
        started.current = true
        observer.disconnect()
        run()
      }
    }, { threshold: 0.25 })
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [data, steps, runs])

  // On a phone the track scrolls sideways: keep the horses in view.
  useEffect(() => {
    const box = scrollRef.current
    if (!box || box.scrollWidth <= box.clientWidth || steps < 1) return
    const track = box.firstElementChild
    const xFrac = (steps === 1 ? LEFT + 40 : LEFT + 40 + (progress * (W - LEFT - RIGHT - 40)) / (steps - 1)) / W
    box.scrollLeft = Math.max(0, xFrac * track.clientWidth - box.clientWidth * 0.55)
  }, [progress, steps])

  if (!data || steps < 1 || field < 2) return null

  const H = TOP + field * ROW + 40
  const xAt = (i) => (steps === 1 ? LEFT + 40 : LEFT + 40 + (i * (W - LEFT - RIGHT - 40)) / (steps - 1))
  const yAt = (rank) => TOP + (rank - 0.5) * ROW
  const eventNames = Object.fromEntries(data.recap.map((e) => [e.id, e.name]))

  const racers = data.standings.map((p, i) => {
    const byStep = data.playedIds.map((id) => p.history.find((h) => h.eventId === id)?.rank ?? null)
    const first = byStep.findIndex((r) => r !== null)
    return { ...p, color: COLORS[i % COLORS.length], byStep, first }
  })

  const now = Math.floor(progress)
  const frac = progress - now
  const rankNow = (r) => r.byStep[now] ?? r.byStep.slice(0, now + 1).filter((v) => v !== null).pop() ?? null

  // Where each horse is right now.
  const spots = racers.filter((r) => r.first >= 0 && r.first <= progress + 1e-6).map((r) => {
    const a = rankNow(r)
    const b = r.byStep[Math.min(now + 1, steps - 1)] ?? a
    const rank = now + 1 < steps && progress >= r.first ? a + (b - a) * frac : a
    const x = xAt(Math.min(progress, steps - 1))
    return { r, rank, x, y: yAt(rank), current: a }
  })
  // Horses on the same rank stand side by side.
  const seen = {}
  spots.sort((p, q) => p.r.rank - q.r.rank).forEach((s) => {
    const k = Math.round(s.rank * 4)
    s.offset = (seen[k] = (seen[k] ?? -1) + 1)
  })

  const pathFor = (r) => {
    const pts = []
    for (let i = r.first; i <= Math.min(now, steps - 1); i++) {
      const rank = r.byStep[i]
      if (rank !== null && rank !== undefined) pts.push([xAt(i), yAt(rank)])
    }
    const spot = spots.find((s) => s.r.name === r.name)
    if (spot && progress > now) pts.push([spot.x, spot.y])
    if (!pts.length) return ""
    // Smooth curve through the points.
    return pts.map(([x, y], i) => {
      if (!i) return `M${x},${y}`
      const [px, py] = pts[i - 1]
      const mx = (px + x) / 2
      return `C${mx},${py} ${mx},${y} ${x},${y}`
    }).join(" ")
  }

  const done = progress >= steps - 1
  const leaderNames = racers.filter((r) => r.rank === 1).map((r) => r.name)

  return (
    <section className="sr" ref={ref}>
      <div className="sr-head">
        <div>
          <span className="lb2-eyebrow">{season} Season race</span>
          <h3>The race for first place</h3>
          <p>
            Every player's Horsewide rank after each event. The finish line is No. 1, at the top
            of the track. Tap a horse to follow one player.
          </p>
        </div>
        <button type="button" className="sr-replay" onClick={() => { setProgress(0); setRuns((n) => n + 1) }}>
          ↻ Replay the race
        </button>
      </div>

      <div className="sr-scroll" ref={scrollRef}>
        <div className="sr-track" style={{ aspectRatio: `${W} / ${H}` }}>
          <svg className="sr-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${season} Horsewide rank after every event`}>
            <defs>
              <pattern id="sr-checker" width="12" height="12" patternUnits="userSpaceOnUse">
                <rect width="12" height="12" fill="#fff" />
                <rect width="6" height="6" fill="#111" />
                <rect x="6" y="6" width="6" height="6" fill="#111" />
              </pattern>
              <linearGradient id="sr-turf" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#2f7a4b" />
                <stop offset="1" stopColor="#1d4f31" />
              </linearGradient>
            </defs>

            <rect x="0" y="0" width={W} height={H} rx="18" fill="url(#sr-turf)" />
            {/* Lanes */}
            {Array.from({ length: field }, (_, i) => (
              <g key={i}>
                <rect x={LEFT} y={TOP + i * ROW} width={W - LEFT - 20} height={ROW} fill={i === 0 ? "rgba(246, 220, 122, .28)" : i % 2 ? "rgba(255,255,255,.04)" : "rgba(0,0,0,.05)"} />
                <text className="sr-lane" x={LEFT - 12} y={TOP + i * ROW + ROW / 2 + 5} textAnchor="end">{i === 0 ? "🏆 1st" : ordinal(i + 1)}</text>
              </g>
            ))}
            {/* Finish line at the top */}
            <rect x={LEFT} y={TOP - 14} width={W - LEFT - 20} height="12" fill="url(#sr-checker)" />
            <text className="sr-finish" x={(W + LEFT) / 2} y={TOP - 24} textAnchor="middle">▲ FINISH LINE: 1ST PLACE ▲</text>
            {/* Event markers */}
            {data.playedIds.map((id, i) => (
              <g key={id}>
                <line x1={xAt(i)} x2={xAt(i)} y1={TOP} y2={TOP + field * ROW} className="sr-post" />
                <text className="sr-event" x={xAt(i)} y={TOP + field * ROW + 22} textAnchor="middle">{eventLabel(eventNames[id]) || `Event ${i + 1}`}</text>
              </g>
            ))}
            {/* Lines */}
            {racers.map((r) => (
              <path
                key={r.name}
                d={pathFor(r)}
                className={`sr-line${focus && focus !== r.name ? " is-dim" : ""}${focus === r.name ? " is-focus" : ""}`}
                stroke={r.color}
              />
            ))}
          </svg>

          {spots.map((s) => (
            <button
              type="button"
              key={s.r.name}
              className={`sr-runner${focus && focus !== s.r.name ? " is-dim" : ""}${focus === s.r.name ? " is-focus" : ""}`}
              style={{ left: `${((s.x - s.offset * 34) / W) * 100}%`, top: `${(s.y / H) * 100}%`, zIndex: 100 - Math.round(s.rank) }}
              onClick={() => setFocus((f) => (f === s.r.name ? null : s.r.name))}
              aria-label={`${s.r.name}, ${ordinal(s.current)}`}
            >
              <Horse color={s.r.color} id={s.r.id} name={s.r.name} leader={done && s.r.rank === 1} />
              <span className="sr-tag" style={{ borderColor: s.r.color }}>
                <b>{s.current ? ordinal(s.current) : ""}</b> {shortName(s.r.name)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {done && leaderNames.length > 0 && (
        <p className="sr-caption">
          {leaderNames.join(" & ")} {leaderNames.length > 1 ? "cross" : "crosses"} the line in first after {steps} event{steps === 1 ? "" : "s"}.{" "}
          <Link to={`/wrapped/${season}`}>See the {season} Wrapped →</Link>
        </p>
      )}
    </section>
  )
}

export default SeasonRace
