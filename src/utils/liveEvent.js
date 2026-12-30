import { useCallback, useEffect, useMemo, useState } from "react"
import { getEvents, getHoleByHole, getMatchEntry, getPlayers } from "../data/googleSheets"
import { PRACTICE_ID, getLiveState, pendingSaves, readCachedState } from "../data/liveScoring"

// "M/D/YY" from the Events tab.
export function parseEventDate(text) {
  const parts = (text || "").split("/").map((p) => p.trim())
  if (parts.length !== 3) return null
  const year = parts[2].length === 2 ? 2000 + Number(parts[2]) : Number(parts[2])
  const date = new Date(year, Number(parts[0]) - 1, Number(parts[1]))
  return isNaN(date) ? null : date
}

// Today's event if there is one, otherwise the next one, otherwise the
// most recent.
export function pickDefaultEvent(events) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dated = events
    .map((e) => ({ e, date: parseEventDate(e.Date) }))
    .filter((x) => x.date)
    .sort((a, b) => a.date - b.date)
  const upcoming = dated.find((x) => x.date >= today)
  return (upcoming || dated[dated.length - 1])?.e || null
}

export function isToday(event) {
  const date = parseEventDate(event?.Date)
  if (!date) return false
  const today = new Date()
  return date.toDateString() === today.toDateString()
}

// ["Jacob Dale", "Kory Nijoka"] -> "jacob dale|kory nijoka" (order doesn't matter)
export function pairKey(names) {
  return names.map((n) => (n || "").trim().toLowerCase()).filter(Boolean).sort().join("|")
}

// Has this team's card been submitted? Checked by players when the script
// reports them (letters can differ between tabs), otherwise by letter.
export function isSubmitted(state, team) {
  if (state?.submittedPairs) return state.submittedPairs.includes(pairKey(team.players))
  return (state?.submitted || []).includes(team.letter)
}

export function formatToPar(value) {
  if (value == null || isNaN(value)) return "-"
  if (value === 0) return "E"
  return value > 0 ? `+${value}` : String(value)
}

// Teams for an event come from the Match Entry tab (one row per player
// with a team letter), shown as Team 1, Team 2... in letter order.
// Players marked as no-shows (the live state's noShows) are left off, even
// before the published Match Entry catches up.
function buildTeams(matchEntry, eventId, noShows = []) {
  const out = new Set(noShows.map((n) => (n.player || "").trim().toLowerCase()))
  const byLetter = {}
  matchEntry.forEach((row) => {
    if (row["Event ID"] !== eventId || !row.Player || !row.Team) return
    if (out.has(row.Player.trim().toLowerCase())) return
    const letter = row.Team.trim()
    if (!byLetter[letter]) byLetter[letter] = []
    byLetter[letter].push(row.Player.trim())
  })
  return Object.keys(byLetter).sort().map((letter, index) => ({
    letter,
    label: `Team ${index + 1}`,
    players: byLetter[letter],
  }))
}

// One team's card: score per hole (index 0-17), contributions per hole
// and contribution totals. Live entries (plus unsent saves from this
// phone) come first; a past event with no live entries is filled in from
// the Hole by Hole tab (score to par) and Match Entry (contribution
// totals - Hole by Hole has no per-hole contributions).
export function teamCard(live, team) {
  const { state, eventId, pars, practice } = live
  const letter = team.letter
  const players = pairKey(team.players)
  const strokes = Array(18).fill(null)
  const contributions = Array.from({ length: 18 }, () => [0, 0])
  ;(state?.scores || []).forEach((s) => {
    // By players when the row has them (letters can differ between tabs).
    const mine = s.players?.some(Boolean) ? pairKey(s.players) === players : s.team === letter
    if (!mine || !(s.hole >= 1 && s.hole <= 18)) return
    strokes[s.hole - 1] = s.strokes
    contributions[s.hole - 1] = s.contributions || [0, 0]
  })
  pendingSaves(eventId, letter).forEach((q) => {
    strokes[q.hole - 1] = q.strokes ?? null
    contributions[q.hole - 1] = q.contributions || [0, 0]
  })

  if (strokes.some(Boolean) || practice || !pars) {
    return { strokes, contributions, contributionTotals: null, source: "live" }
  }

  const official = officialCard(live, team)
  if (!official) return { strokes, contributions, contributionTotals: null, source: "live" }
  return { ...official, contributions: null, source: "history" }
}

// A past team's card from the Hole by Hole tab (score per hole) and Match
// Entry (contribution totals and team score), or null when neither has it.
export function officialCard(live, team) {
  const { pars, eventName, baseId, holeRows = [], matchEntry = [] } = live
  const letter = team.letter
  const strokes = Array(18).fill(null)
  const entries = team.players.map((player) => matchEntry.find(
    (r) => r["Event ID"] === baseId && (r.Player || "").trim() === player && (r.Team || "").trim() === letter
  ))
  const contributionTotals = entries.map((entry) => {
    const value = parseFloat(entry?.Contributions)
    return isNaN(value) ? null : value
  })
  // The official team score (to par) from Match Entry.
  const officialToPar = parseFloat(entries.find((e) => e?.["Team Score"])?.["Team Score"])

  const name = eventName.toLowerCase()
  // Find the team's Hole by Hole row by its players, then by letter.
  const sameEvent = (r) => (r["Event Name"] || "").trim().toLowerCase() === name
  const players = pairKey(team.players)
  const row = pars && (holeRows.find((r) => sameEvent(r) && pairKey((r.Team || "").split("/")) === players)
    || holeRows.find((r) => sameEvent(r) && (r["Team letter"] || "").trim() === letter))
  if (row) {
    for (let h = 1; h <= 18; h++) {
      const toPar = parseFloat(row[`Hole ${h}`])
      if (!isNaN(toPar)) strokes[h - 1] = pars[h - 1] + toPar
    }
  }

  // A pre-made Hole by Hole row with no scores yet doesn't count.
  const hasScores = strokes.some(Boolean)
  if (!hasScores && contributionTotals.every((v) => v == null)) return null
  return {
    strokes,
    contributionTotals,
    officialToPar: isNaN(officialToPar) ? null : officialToPar,
  }
}

// Tiebreak for teams level on score: the front nine (holes 1-9), then the
// back nine counted back from the 18th - last 6, last 3, the 18th alone.
// (Level on the total and the front nine means level on the full back
// nine, so that part goes by its closing holes.) Championship events
// (alt shot) go by the back nine (holes 10-18) first instead. Same rule
// the Apps Script uses for Placement and the Winner.
const TIEBREAK_HOLES = [[0, 1, 2, 3, 4, 5, 6, 7, 8], [12, 13, 14, 15, 16, 17], [15, 16, 17], [17]]
const CHAMPIONSHIP_TIEBREAK_HOLES = [[9, 10, 11, 12, 13, 14, 15, 16, 17], [12, 13, 14, 15, 16, 17], [15, 16, 17], [17]]

// True for a Championship event (Events tab "Event Type"). Championships
// are played alt shot: contributions don't count and points split 50-50.
export function isChampionshipEvent(event) {
  return (event?.["Event Type"] || "").trim().toLowerCase() === "championship"
}

// Negative when card a wins the tiebreak, 0 when it can't split them
// (still level, or either card is missing a hole).
export function compareTiebreak(a, b, championship = false) {
  if (!a?.strokes.every(Boolean) || !b?.strokes.every(Boolean)) return 0
  for (const holes of championship ? CHAMPIONSHIP_TIEBREAK_HOLES : TIEBREAK_HOLES) {
    const diff = holes.reduce((t, h) => t + a.strokes[h] - b.strokes[h], 0)
    if (diff) return diff
  }
  return 0
}

export function summarizeCard(card, pars) {
  let total = 0
  let toPar = 0
  let thru = 0
  card.strokes.forEach((s, i) => {
    if (!s) return
    thru += 1
    total += s
    if (pars) toPar += s - pars[i]
  })
  return { total, toPar: pars && thru ? toPar : thru ? null : 0, thru }
}

// The event a page is showing. The practice round borrows the next
// event's course and teams under its own always-open ID.
function resolveEvent(events, eventIdParam) {
  const practice = eventIdParam === PRACTICE_ID
  const base = eventIdParam && !practice
    ? events.find((e) => e["Event ID"] === eventIdParam) || null
    : pickDefaultEvent(events)
  const eventName = practice ? "Practice Round" : (base?.["Event Name"] || "").trim()
  return {
    event: base && practice ? { ...base, "Event ID": PRACTICE_ID, "Event Name": eventName } : base,
    baseId: base?.["Event ID"] || "",
    practice,
    eventId: base ? (practice ? PRACTICE_ID : base["Event ID"]) : "",
    course: (base?.Course || "").trim(),
    eventName,
    date: (base?.Date || "").trim(),
  }
}

export function useLiveEvent(eventIdParam) {
  const [events, setEvents] = useState([])
  const [matchEntry, setMatchEntry] = useState([])
  const [holeRows, setHoleRows] = useState([])
  const [playerIds, setPlayerIds] = useState({})
  const [state, setState] = useState(null)
  const [error, setError] = useState("")
  const [loadedAt, setLoadedAt] = useState(null)

  useEffect(() => {
    getEvents().then(setEvents)
    getMatchEntry().then(setMatchEntry)
    getHoleByHole().then(setHoleRows)
    getPlayers().then((rows) => {
      const ids = {}
      rows.forEach((p) => { ids[p.Name] = p["Player ID"] })
      setPlayerIds(ids)
    })
  }, [])

  const resolved = useMemo(() => resolveEvent(events, eventIdParam), [events, eventIdParam])
  const { event, baseId, practice, eventId, course, eventName, date } = resolved

  const refresh = useCallback(() => {
    if (!eventId) return Promise.resolve()
    return getLiveState({ eventId, course, eventName, date })
      .then((data) => {
        setState(data)
        setError("")
        setLoadedAt(new Date())
      })
      .catch(() => {
        // No signal: fall back to the copy saved on this phone.
        const cached = readCachedState(eventId)
        if (cached) setState((current) => current || cached)
        setError(cached
          ? "No signal - showing the scores saved on this phone. New holes will send when you're back in range."
          : "Couldn't reach live scoring - check your signal.")
      })
  }, [eventId, course, eventName, date])

  useEffect(() => {
    refresh()
  }, [refresh])

  return {
    events,
    event,
    eventId,
    course,
    eventName,
    date,
    editable: Boolean(state?.editable),
    practice,
    baseId,
    holeRows,
    matchEntry,
    teams: baseId ? buildTeams(matchEntry, baseId, practice ? [] : state?.noShows) : [],
    playerIds,
    state,
    setState,
    pars: state?.pars || null,
    error,
    loadedAt,
    refresh,
    loading: events.length === 0,
  }
}
