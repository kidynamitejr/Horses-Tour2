// Automatic event recaps for News. Once an event has a Winner on the
// Events tab, a recap is written from the sheet data: who won and by how
// much, the finishing order, the best hole of the day, the biggest
// comeback from the turn, the toughest hole and what it did to the
// Horsewide Standings. Nothing is saved anywhere: recaps are rebuilt every
// time, so a corrected score or tiebreak shows up in the story on its own.

import { getEvents, getHoleByHole, getMatchEntry, getNews, getPlayers } from "../data/googleSheets"
import { eventDate } from "./season"
import { buildWrapped, joinNames } from "./wrapped"
import { COURSES } from "../siteConfig"

const clean = (s) => String(s ?? "").trim()
const key = (s) => clean(s).toLowerCase()
const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.-]/g, ""))
  return Number.isFinite(n) ? n : null
}
const toPar = (n) => (n === 0 ? "even par" : n > 0 ? `+${n}` : `${n}`)
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`
function courseImage(course) {
  const c = COURSES.find((x) => key(x.name) === key(course))
  return c ? c.image : ""
}

const HOLE_NAMES = { "-3": "an albatross", "-2": "an eagle", "-1": "a birdie" }

export const RECAP_PREFIX = "recap-"

export function isRecapId(id) {
  return String(id || "").startsWith(RECAP_PREFIX)
}

// "The Island Championship" -> "2026 The Island Championship" unless the
// name already carries its year.
function titleOf(event, year) {
  const name = clean(event["Event Name"])
  return /^\d{4}\b/.test(name) ? name : `${year} ${name.replace(/^the\s+/i, "")}`
}

function teamsFor(event, matchEntry) {
  const id = clean(event["Event ID"])
  const teams = {}
  matchEntry.forEach((r) => {
    if (clean(r["Event ID"]) !== id || !clean(r.Player) || !clean(r.Team)) return
    const score = num(r["Team Score"])
    if (score === null) return
    const letter = clean(r.Team)
    if (!teams[letter]) teams[letter] = { letter, players: [], score, place: num(r.Placement) }
    teams[letter].players.push(clean(r.Player))
  })
  return Object.values(teams).sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || a.score - b.score)
}

// Each team's 18 scores to par from Hole by Hole (null when incomplete).
function cardsFor(event, teams, holeRows) {
  const name = key(event["Event Name"])
  const pairKey = (names) => names.map(key).sort().join("|")
  return teams.map((t) => {
    const row = holeRows.find((r) => key(r["Event Name"]) === name && pairKey(clean(r.Team).split("/")) === pairKey(t.players))
      || holeRows.find((r) => key(r["Event Name"]) === name && clean(r["Team letter"]) === t.letter)
    const holes = row ? Array.from({ length: 18 }, (_, i) => num(row[`Hole ${i + 1}`])) : null
    return { ...t, holes: holes && holes.every((h) => h !== null) ? holes : null }
  })
}

function buildRecap(event, ctx) {
  const date = eventDate(event.Date)
  const year = date.getFullYear()
  const teams = teamsFor(event, ctx.matchEntry)
  if (teams.length < 2) return null
  const cards = cardsFor(event, teams, ctx.holeRows)
  const title = titleOf(event, year)
  const course = clean(event.Course)
  const championship = key(event["Event Type"]) === "championship"
  const major = key(event["Event Type"]) === "major"
  const names = (t) => joinNames(t.players)
  const when = date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })

  const winner = teams[0]
  const second = teams[1]
  const margin = second.score - winner.score
  const paragraphs = []

  // The winner.
  let lead = `${names(winner)} won the ${title} at ${course} on ${when}, shooting ${toPar(winner.score)}`
  if (championship) lead += " in alternate shot"
  if (margin > 0) {
    lead += ` to beat ${names(second)} by ${plural(margin, "stroke")}.`
  } else {
    const nine = championship ? "back" : "front"
    const cardOf = (t) => cards.find((c) => c.letter === t.letter)?.holes
    const sumNine = (h) => (championship ? h.slice(9) : h.slice(0, 9)).reduce((x, y) => x + y, 0)
    const [w, s2] = [cardOf(winner), cardOf(second)]
    const detail = w && s2 && sumNine(w) !== sumNine(s2) ? ` (${toPar(sumNine(w))} to ${toPar(sumNine(s2))})` : ""
    lead += `. They finished level with ${names(second)} and took it on the tiebreak with the better ${nine} nine${detail}.`
  }
  if (championship) lead += ` That makes them the ${year} Horses Tour champions.`
  else if (major) lead += " It's a major, so the win comes with extra points."
  paragraphs.push(lead)

  // Payout.
  const payout = clean(event["Winnings ({Per Person)"])
  if (/^\$?\d/.test(payout)) paragraphs.push(`Each winner takes home ${payout.startsWith("$") ? payout : `$${payout}`}.`)

  const full = cards.filter((c) => c.holes)
  const holeLine = []

  // Best hole of the day.
  if (full.length) {
    let best = null
    full.forEach((c) => c.holes.forEach((s, i) => {
      if (best === null || s < best.score) best = { score: s, list: [] }
      if (s === best.score) best.list.push({ team: c, hole: i + 1 })
    }))
    if (best && best.score < 0) {
      const what = HOLE_NAMES[best.score] || `${best.score} on a hole`
      if (best.list.length <= 2) {
        holeLine.push(`Shot of the day: ${best.list.map((b) => `${names(b.team)} made ${what} on hole ${b.hole}`).join(", and ")}.`)
      }
    }
    const birdies = full.map((c) => ({ c, n: c.holes.filter((s) => s < 0).length }))
    const total = birdies.reduce((t, b) => t + b.n, 0)
    const most = Math.max(...birdies.map((b) => b.n))
    const mostTeams = birdies.filter((b) => b.n === most && most > 0)
    if (total) {
      holeLine.push(`The field made ${plural(total, "birdie")}${mostTeams.length === 1 && most > 1 ? `, ${most} of them from ${names(mostTeams[0].c)}` : ""}.`)
    }
    // Toughest hole.
    const avg = Array.from({ length: 18 }, (_, i) => full.reduce((t, c) => t + c.holes[i], 0) / full.length)
    const hardest = avg.indexOf(Math.max(...avg))
    if (avg[hardest] > 0) holeLine.push(`Hole ${hardest + 1} played toughest, averaging ${avg[hardest] > 0 ? "+" : ""}${avg[hardest].toFixed(1)} to par.`)
  }
  if (holeLine.length) paragraphs.push(holeLine.join(" "))

  // Biggest comeback: place at the turn vs where they finished.
  if (full.length >= 3) {
    const front = full.map((c) => ({ c, f: c.holes.slice(0, 9).reduce((a, b) => a + b, 0) }))
    const placeAtTurn = (t) => 1 + front.filter((o) => o.f < t.f).length
    const moves = front.map((t) => ({ ...t, at: placeAtTurn(t), fin: teams.indexOf(teams.find((x) => x.letter === t.c.letter)) + 1 }))
      .map((m) => ({ ...m, gain: m.at - m.fin }))
    const top = moves.sort((a, b) => b.gain - a.gain)[0]
    if (top && top.gain >= 2) {
      const back = top.c.holes.slice(9).reduce((a, b) => a + b, 0)
      paragraphs.push(`Biggest comeback: ${names(top.c)} were ${ordinal(top.at)} at the turn, then played the back nine in ${toPar(back)} to finish ${ordinal(top.fin)}.`)
    }
  }

  // Finishing order.
  const order = teams.map((t, i) => `${ordinal(t.place ?? i + 1)}: ${names(t)} (${toPar(t.score)})`)
  paragraphs.push(`Final results\n${order.join("\n")}`)

  // Horsewide Standings after the event.
  const season = ctx.seasons[year]
  if (season) {
    const id = clean(event["Event ID"])
    const idx = season.playedIds.indexOf(id)
    if (idx >= 0) {
      const rankAt = (s, i) => s.history.find((h) => h.eventId === season.playedIds[i])?.rank
      const leader = season.standings.filter((s) => rankAt(s, idx) === 1)
      const moved = idx > 0
        ? season.standings
          .map((s) => ({ s, before: rankAt(s, idx - 1), after: rankAt(s, idx) }))
          .filter((m) => m.before && m.after)
          .map((m) => ({ ...m, gain: m.before - m.after }))
          .sort((a, b) => b.gain - a.gain)[0]
        : null
      const parts = []
      if (leader.length) parts.push(`${joinNames(leader.map((s) => s.name))} ${leader.length > 1 ? "share" : "holds"} first place in the ${year} Horsewide Standings after this one`)
      if (moved && moved.gain > 0) parts.push(`${moved.s.name} made the biggest climb, from ${ordinal(moved.before)} to ${ordinal(moved.after)}`)
      if (parts.length) paragraphs.push(`${parts.join(", and ")}.`)
    }
  }

  const headline = margin > 0
    ? `${title} recap: ${names(winner)} win by ${plural(margin, "stroke")}`
    : `${title} recap: ${names(winner)} win on the tiebreak`

  return {
    "Article ID": `${RECAP_PREFIX}${clean(event["Event ID"])}`,
    Date: `${date.getMonth() + 1}/${date.getDate()}`,
    Headline: headline,
    Image: clean(event["Winner Picture"]) || courseImage(course),
    Article: paragraphs.join("\n\n"),
    recap: true,
    sortDate: date,
  }
}

// Recaps for every event with a Winner, newest first.
export async function getEventRecaps() {
  const [events, matchEntry, holeRows, players] = await Promise.all([
    getEvents(),
    getMatchEntry(),
    getHoleByHole().catch(() => []),
    getPlayers(),
  ])
  const done = events
    .filter((e) => clean(e["Event Name"]) && clean(e.Winner) && eventDate(e.Date))
    .sort((a, b) => eventDate(b.Date) - eventDate(a.Date))
  const seasons = {}
  new Set(done.map((e) => eventDate(e.Date).getFullYear())).forEach((year) => {
    seasons[year] = buildWrapped({ season: year, players, matchEntry, events, holeRows: [] })
  })
  const ctx = { matchEntry, holeRows, seasons }
  return done.map((e) => {
    try {
      return buildRecap(e, ctx)
    } catch (error) {
      console.error(error)
      return null
    }
  }).filter(Boolean)
}

// News articles plus recaps, for the article page.
export async function getNewsAndRecaps() {
  const [news, recaps] = await Promise.all([getNews(), getEventRecaps().catch(() => [])])
  return [...recaps, ...news]
}
