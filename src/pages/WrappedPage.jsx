import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import confetti from "canvas-confetti"

import { getEvents, getHoleByHole, getMatchEntry, getPlayers } from "../data/googleSheets"
import { buildWrapped, joinNames, ordinalShort, toPar } from "../utils/wrapped"
import { cutoutUrl, nextPlayerImage } from "../utils/headshot"
import { LOGO } from "../siteConfig"
import "../wrapped.css"

const DEFAULT_SEASON = 2026

// Background music: "Full Gallop", a hard-hitting original track made for the site
// (scripts/make-wrapped-song.py), so it's free to use. Browsers only allow
// sound after a tap, so it starts right away when Wrapped is opened from
// the home page, otherwise on the first tap. The speaker button mutes it,
// and the choice is remembered.
const SONG = `${import.meta.env.BASE_URL}audio/full-gallop.mp3`
const MUTE_KEY = "wrappedMuted"

function Cutout({ id, name, className = "" }) {
  const [src, setSrc] = useState(cutoutUrl(id))
  return <img className={className} src={src} alt={name} onError={() => setSrc(nextPlayerImage)} />
}

// A player's cut-out photo standing on a grey panel, like the player cards.
function Face({ id, name }) {
  return (
    <span className="wr-face">
      <Cutout id={id} name={name} className="wr-face-photo" />
    </span>
  )
}

const fmt = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "–")
const money = (n) => `$${Math.round(n || 0).toLocaleString("en-US")}`

// A little line of a player's Horsewide rank after each event (1st at top).
function RankTrail({ history, field }) {
  if (!history || history.length < 2) return null
  const w = 260
  const h = 70
  const max = Math.max(field, ...history.map((p) => p.rank))
  const x = (i) => 8 + (i * (w - 16)) / (history.length - 1)
  const y = (r) => 8 + ((r - 1) * (h - 16)) / Math.max(max - 1, 1)
  const d = history.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.rank)}`).join(" ")
  return (
    <svg className="wr-trail" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Horsewide rank after each event">
      <path d={d} />
      {history.map((p, i) => (
        <g key={p.eventId}>
          <circle cx={x(i)} cy={y(p.rank)} r={i === history.length - 1 ? 6 : 4} />
          <text x={x(i)} y={y(p.rank) - 9}>{p.rank}</text>
        </g>
      ))}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Slides
// ---------------------------------------------------------------------------

function IntroSlide({ data }) {
  return (
    <div className="wr-center">
      <img className="wr-logo" src={LOGO} alt="Horses Tour" />
      <span className="wr-kicker">Horsewide Wrapped</span>
      <h1 className="wr-mega">{data.season}</h1>
      <p className="wr-lead">
        {data.totals.events} events. {data.totals.players} players. One leaderboard.
        Here's how the {data.season} Horses Tour season went down.
      </p>
      <span className="wr-hint">Tap to start →</span>
    </div>
  )
}

function NumbersSlide({ data }) {
  const t = data.totals
  const tiles = [
    { v: t.events, l: "events played" },
    { v: t.courses, l: "different courses" },
    { v: t.players, l: "players on the leaderboard" },
    { v: t.teams, l: "team rounds" },
    { v: money(t.purse), l: "in buy-ins" },
    { v: t.winners, l: "different winners" },
    { v: t.majors, l: "majors & championships" },
    t.birdies ? { v: t.birdies, l: "team birdies tracked" } : null,
  ].filter(Boolean)
  return (
    <div>
      <span className="wr-kicker">The season in numbers</span>
      <h2 className="wr-title">{data.season} by the numbers</h2>
      <div className="wr-tiles">
        {tiles.map((tile, i) => (
          <div className="wr-tile" key={tile.l} style={{ animationDelay: `${i * 90}ms` }}>
            <b>{tile.v}</b>
            <span>{tile.l}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function RecapSlide({ data }) {
  return (
    <div>
      <span className="wr-kicker">Every event, every winner</span>
      <h2 className="wr-title">The road to the Championship</h2>
      <ol className="wr-recap">
        {data.recap.map((e, i) => (
          <li key={e.id} style={{ animationDelay: `${i * 80}ms` }} className={e.type ? `is-${e.type.toLowerCase()}` : ""}>
            <span className="wr-recap-num">{i + 1}</span>
            <span className="wr-recap-event">
              <strong>{e.name}</strong>
              <small>{e.course}{e.type && e.type.toLowerCase() !== "regular" ? ` · ${e.type}` : ""}</small>
            </span>
            <span className="wr-recap-win">{e.winners.join(" & ")}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function ChampionshipSlide({ data }) {
  const final = [...data.recap].reverse().find((e) => e.type.toLowerCase() === "championship")
  if (!final) return null
  return (
    <div className="wr-center">
      <span className="wr-kicker">The season finale</span>
      <h2 className="wr-title">{final.name}</h2>
      <div className="wr-duo">
        {final.winners.map((n) => (
          <Cutout key={n} id={data.idByName[n]} name={n} className="wr-duo-photo" />
        ))}
      </div>
      <p className="wr-big-name">{joinNames(final.winners)}</p>
      <p className="wr-lead">
        won the {data.season} Championship at {final.course}
        {final.score !== null ? <>, shooting <b>{toPar(final.score)}</b> in alternate shot</> : null}.
      </p>
    </div>
  )
}

function DrumrollSlide({ data }) {
  return (
    <div className="wr-center">
      <span className="wr-kicker">After {data.totals.events} events…</span>
      <h2 className="wr-mega wr-mega-sm">One player finished on top of the Horsewide Standings.</h2>
      <span className="wr-hint">Tap to find out who →</span>
    </div>
  )
}

function ChampionSlide({ data }) {
  const p = data.standings[0]
  const field = data.standings.length
  const atTop = p.history.filter((h) => h.rank === 1).length
  const second = data.standings.find((s) => s.rank === 2)

  useEffect(() => {
    const colors = ["#c9a227", "#ffffff", "#1a9fe0"]
    confetti({ particleCount: 140, spread: 90, origin: { y: 0.35 }, colors, zIndex: 10001 })
    const t = setTimeout(() => confetti({ particleCount: 90, spread: 120, origin: { y: 0.5 }, colors, zIndex: 10001 }), 500)
    return () => clearTimeout(t)
  }, [])

  const facts = [
    { v: fmt(p.rf), l: "Ranking Factor" },
    { v: p.wins.length, l: p.wins.length === 1 ? "win" : "wins" },
    { v: p.top3, l: "top-3 finishes" },
    { v: p.events, l: "events played" },
    { v: fmt(p.best?.points), l: "best single event" },
    p.winnings ? { v: money(p.winnings), l: "won" } : { v: fmt(p.avgFinish, 1), l: "average finish" },
  ]

  return (
    <div className="wr-champ">
      <div className="wr-champ-head">
        <span className="wr-kicker">{p.tied ? "Tied for No. 1" : `Your ${data.season} Horsewide No. 1`}</span>
        <h2 className="wr-champ-name">{p.name}</h2>
        {second && (
          <p className="wr-sub">
            Finished {fmt(p.rf - second.rf)} ahead of {second.name}
            {atTop === p.history.length && atTop > 1
              ? ", and led the Horsewide Standings wire to wire."
              : atTop > 1 ? `, and sat at No. 1 after ${atTop} of the ${p.history.length} events played.` : "."}
          </p>
        )}
      </div>

      <div className="wr-champ-art">
        <span className="wr-champ-crown" aria-hidden="true">👑</span>
        <Cutout id={p.id} name={p.name} className="wr-champ-photo" />
      </div>

      <div className="wr-facts">
        {facts.map((f) => (
          <div key={f.l}>
            <b>{f.v}</b>
            <span>{f.l}</span>
          </div>
        ))}
      </div>

      {p.wins.length > 0 && (
        <div className="wr-champ-wins">
          <h3>Events won</h3>
          <ul>
            {p.wins.map((r) => (
              <li key={r.eventId}>
                <span>🏆</span>
                <strong>{String(r.event["Event Name"]).trim()}</strong>
                <small>
                  {String(r.event.Course).trim()}
                  {r.teamScore !== null ? ` · ${toPar(r.teamScore)}` : ""}
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="wr-champ-trail">
        <h3>Rank after every event</h3>
        <RankTrail history={p.history} field={field} />
      </div>
    </div>
  )
}

function PodiumSlide({ data }) {
  const top = [1, 2, 3].map((r) => data.standings.find((s) => s.rank === r) || data.standings[r - 1]).filter(Boolean)
  const order = [top[1], top[0], top[2]].filter(Boolean)
  return (
    <div className="wr-center">
      <span className="wr-kicker">Final Horsewide Standings</span>
      <h2 className="wr-title">The {data.season} podium</h2>
      <div className="wr-podium">
        {order.map((p) => (
          <div key={p.name} className={`wr-step is-${p.rank}`}>
            <Cutout id={p.id} name={p.name} className="wr-step-photo" />
            <strong>{p.name}</strong>
            <span className="wr-step-rf">{fmt(p.rf)} RF</span>
            <div className="wr-step-block">
              <b>{p.tied ? "T" : ""}{p.rank}</b>
              <small>{p.wins.length} W · {p.top3} top 3</small>
            </div>
          </div>
        ))}
      </div>
      <ol className="wr-rest" start={4}>
        {data.standings.slice(3, 8).map((p) => (
          <li key={p.name}>
            <span>{p.tied ? "T" : ""}{p.rank}</span>
            <strong>{p.name}</strong>
            <em>{fmt(p.rf)}</em>
          </li>
        ))}
      </ol>
    </div>
  )
}

function StandoutsIntro() {
  return (
    <div className="wr-center">
      <span className="wr-kicker">But wait, there's more</span>
      <h2 className="wr-mega wr-mega-sm">The standouts</h2>
      <p className="wr-lead">The leaderboard doesn't tell the whole story. These players owned a category of their own.</p>
    </div>
  )
}

function StandoutSlide({ item, data }) {
  return (
    <div className="wr-center wr-standout">
      <span className="wr-emoji" aria-hidden="true">{item.emoji}</span>
      <span className="wr-kicker">{data.season} award</span>
      <h2 className="wr-title">{item.title}</h2>
      <div className={`wr-standout-faces${item.players.length > 3 ? " is-many" : item.players.length > 1 ? " is-few" : ""}`}>
        {item.players.map((p) => (
          <Face key={p.name} id={p.id} name={p.name} />
        ))}
      </div>
      <p className="wr-big-name">{joinNames(item.players.map((p) => p.name))}</p>
      <span className="wr-stat-pill">{item.stat}</span>
      <p className="wr-lead">{item.text}</p>
    </div>
  )
}

function AwardsSlide({ data }) {
  return (
    <div>
      <span className="wr-kicker">Awards recap</span>
      <h2 className="wr-title">{data.season} superlatives</h2>
      <ul className="wr-awards">
        {data.standouts.map((s) => (
          <li key={s.id}>
            <span aria-hidden="true">{s.emoji}</span>
            <strong>{s.title}</strong>
            <em>{s.players.length > 3 ? `${s.players.length} players` : joinNames(s.players.map((p) => p.name))}</em>
          </li>
        ))}
      </ul>
    </div>
  )
}

function YouSlide({ data, picked, onPick }) {
  const p = data.standings.find((s) => s.name === picked)
  const awards = p ? data.standouts.filter((s) => s.players.some((x) => x.name === p.name)) : []
  return (
    <div className="wr-you" onClick={(e) => e.stopPropagation()}>
      <span className="wr-kicker">Your Wrapped</span>
      <h2 className="wr-title">Find your {data.season}</h2>
      <select value={picked || ""} onChange={(e) => onPick(e.target.value)} aria-label="Pick a player">
        <option value="">Pick a player…</option>
        {[...data.standings].sort((a, b) => a.name.localeCompare(b.name)).map((s) => (
          <option key={s.name} value={s.name}>{s.name}</option>
        ))}
      </select>

      {p && (
        <div className="wr-card" key={p.name}>
          <div className="wr-card-top">
            <Face id={p.id} name={p.name} />
            <div>
              <strong>{p.name}</strong>
              <span>
                Finished <b>{p.tied ? "T" : ""}{ordinalShort(p.rank)}</b> of {data.standings.length} · {fmt(p.rf)} RF
              </span>
            </div>
          </div>
          <div className="wr-card-grid">
            <div><b>{p.events}</b><span>events</span></div>
            <div><b>{p.wins.length}</b><span>wins</span></div>
            <div><b>{p.top3}</b><span>top 3s</span></div>
            <div><b>{fmt(p.avgFinish, 1)}</b><span>avg finish</span></div>
            <div><b>{p.birdies}</b><span>team birdies</span></div>
            <div><b>{money(p.winnings)}</b><span>won</span></div>
          </div>
          {p.best && (
            <p className="wr-card-line">
              Best day: <b>{String(p.best.event["Event Name"]).trim()}</b>, finishing {ordinalShort(p.best.placement)} for {fmt(p.best.points)} points.
            </p>
          )}
          {p.wins.length > 0 && (
            <p className="wr-card-line">Won: <b>{p.wins.map((r) => String(r.event["Event Name"]).trim()).join(", ")}</b></p>
          )}
          {awards.length > 0 && (
            <p className="wr-card-line">Awards: <b>{awards.map((a) => `${a.emoji} ${a.title}`).join("  ")}</b></p>
          )}
          {p.history.length > 1 && <p className="wr-card-line">Horsewide rank after each event:</p>}
          <RankTrail history={p.history} field={data.standings.length} />
          <Link className="wr-card-link" to={`/player-profile/${p.id}`}>Full profile →</Link>
        </div>
      )}

      {!p && (
        <div className="wr-outro">
          <p className="wr-lead">Thanks for a great {data.season}, Horses. See you on the first tee.</p>
          <div className="wr-outro-links">
            <Link to="/leaderboard" className="wr-btn">Leaderboard</Link>
            <Link to="/schedule" className="wr-btn wr-btn-ghost">Next season's schedule</Link>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

function WrappedPage() {
  const params = useParams()
  const season = Number(params.season) || DEFAULT_SEASON
  const navigate = useNavigate()
  const [data, setData] = useState(undefined)
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState("")
  const audio = useRef(null)
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(MUTE_KEY) === "1" } catch { return false }
  })
  const [playing, setPlaying] = useState(false)

  const startMusic = useCallback(() => {
    const el = audio.current
    if (!el || muted || !el.paused) return
    el.volume = 0.45
    el.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }, [muted])

  // Start now if the browser allows it, otherwise on the first tap or key.
  useEffect(() => {
    startMusic()
    const kick = (e) => {
      if (e.target.closest?.(".wr-sound")) return
      startMusic()
    }
    window.addEventListener("pointerdown", kick)
    window.addEventListener("keydown", kick)
    return () => {
      window.removeEventListener("pointerdown", kick)
      window.removeEventListener("keydown", kick)
    }
  }, [startMusic, data])

  useEffect(() => {
    const el = audio.current
    return () => { if (el) el.pause() }
  }, [])

  const toggleMusic = (e) => {
    e.stopPropagation()
    const el = audio.current
    const next = !(muted || !playing)
    if (next) {
      el?.pause()
      setPlaying(false)
    } else if (el) {
      el.volume = 0.45
      el.play().then(() => setPlaying(true)).catch(() => {})
    }
    setMuted(next)
    try { localStorage.setItem(MUTE_KEY, next ? "1" : "0") } catch { /* private mode */ }
  }

  useEffect(() => {
    Promise.all([getPlayers(), getMatchEntry(), getEvents(), getHoleByHole().catch(() => [])])
      .then(([players, matchEntry, events, holeRows]) => setData(buildWrapped({ season, players, matchEntry, events, holeRows })))
      .catch(() => setData(null))
  }, [season])

  const slides = useMemo(() => {
    if (!data) return []
    const list = [
      { k: "intro", theme: "navy", el: <IntroSlide data={data} /> },
      { k: "numbers", theme: "sky", el: <NumbersSlide data={data} /> },
      { k: "recap", theme: "green", el: <RecapSlide data={data} /> },
    ]
    if (data.recap.some((e) => e.type.toLowerCase() === "championship")) {
      list.push({ k: "final", theme: "sunset", el: <ChampionshipSlide data={data} /> })
    }
    list.push(
      { k: "drum", theme: "black", el: <DrumrollSlide data={data} /> },
      { k: "champ", theme: "gold", el: <ChampionSlide data={data} /> },
      { k: "podium", theme: "navy", el: <PodiumSlide data={data} /> },
      { k: "standouts", theme: "purple", el: <StandoutsIntro /> },
    )
    const themes = ["sky", "green", "pink", "sunset", "purple", "teal"]
    data.standouts.forEach((item, i) => {
      list.push({ k: `s-${item.id}`, theme: themes[i % themes.length], el: <StandoutSlide item={item} data={data} /> })
    })
    list.push({ k: "awards", theme: "navy", el: <AwardsSlide data={data} /> })
    return list
  }, [data])

  const total = slides.length + 1
  const go = useCallback((step) => setIndex((i) => Math.min(Math.max(i + step, 0), total - 1)), [total])
  const close = useCallback(() => navigate("/"), [navigate])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1)
      else if (e.key === "ArrowLeft") go(-1)
      else if (e.key === "Escape") close()
    }
    window.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [go, close])

  const onTap = (e) => {
    if (e.target.closest("a, button, select")) return
    const rect = e.currentTarget.getBoundingClientRect()
    go(e.clientX - rect.left < rect.width * 0.3 ? -1 : 1)
  }

  if (data === undefined) {
    return <div className="wr wr-theme-navy"><div className="wr-center wr-loading"><span className="wr-spinner" />Loading your Wrapped…</div></div>
  }

  if (data === null) {
    return (
      <div className="wr wr-theme-navy">
        <div className="wr-center">
          <h2 className="wr-title">No {season} season to wrap yet.</h2>
          <Link className="wr-btn" to="/">Back home</Link>
        </div>
      </div>
    )
  }

  const isLast = index === total - 1
  const slide = isLast ? { k: "you", theme: "black" } : slides[index]

  return (
    <div className={`wr wr-theme-${slide.theme}`} role="dialog" aria-label={`${season} Horsewide Wrapped`}>
      <div className="wr-bars" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < index ? "is-done" : i === index ? "is-now" : ""} />
        ))}
      </div>

      <button type="button" className="wr-close" onClick={close} aria-label="Close Wrapped">✕</button>
      <button
        type="button"
        className="wr-sound"
        onClick={toggleMusic}
        aria-label={playing ? "Mute music" : "Play music"}
        title={playing ? "Mute music" : "Play music"}
      >
        {playing ? "🔊" : "🔇"}
      </button>
      <audio ref={audio} src={SONG} loop preload="auto" />

      <div className="wr-stage" onClick={isLast ? undefined : onTap}>
        <div className="wr-slide" key={slide.k}>
          {isLast ? <YouSlide data={data} picked={picked} onPick={setPicked} /> : slide.el}
        </div>
      </div>

      <div className="wr-nav">
        <button type="button" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous">‹</button>
        <span>{index + 1} / {total}</span>
        <button type="button" onClick={() => (isLast ? setIndex(0) : go(1))} aria-label={isLast ? "Start over" : "Next"}>
          {isLast ? "↺" : "›"}
        </button>
      </div>
    </div>
  )
}

export default WrappedPage
