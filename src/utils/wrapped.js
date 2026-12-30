// Horsewide Wrapped: a year-end recap built straight from the sheet data,
// so a corrected result (a re-scored round, a tiebreak) shows up here on
// its own. Everything is limited to the events dated in the chosen season.
//
// Horsewide standings = Ranking Factor, the average Match Ranking Points a
// player earned per event they played (same as the Leaderboard).

import { getPlayerWinnings } from "./winnings.js"
import { HOLES, parseScore } from "./courseHistory.js"

// "M/D/YY" from the Events tab.
function parseEventDate(text) {
  const parts = String(text || "").split("/").map((p) => p.trim())
  if (parts.length !== 3) return null
  const year = parts[2].length === 2 ? 2000 + Number(parts[2]) : Number(parts[2])
  const date = new Date(year, Number(parts[0]) - 1, Number(parts[1]))
  return isNaN(date) ? null : date
}

const clean = (s) => String(s || "").trim()
const key = (s) => clean(s).toLowerCase()
const isSub = (name) => /\(sub\)/i.test(name)
const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.-]/g, ""))
  return Number.isFinite(n) ? n : null
}
const isBigEvent = (type) => ["major", "championship"].includes(key(type))

// "A", "A & B", "A, B & C"
export function joinNames(names) {
  if (names.length <= 1) return names[0] || ""
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`
}

// Everyone tied for the top value (higher is better unless `low`).
function leaders(entries, value, { low = false, min = -Infinity } = {}) {
  const scored = entries
    .map((e) => ({ ...e, v: value(e) }))
    .filter((e) => Number.isFinite(e.v) && (low ? true : e.v > min))
  if (!scored.length) return null
  const best = low ? Math.min(...scored.map((e) => e.v)) : Math.max(...scored.map((e) => e.v))
  const top = scored.filter((e) => Math.abs(e.v - best) < 1e-9)
  return { value: best, players: top }
}

function rankBy(list, value) {
  const sorted = [...list].sort((a, b) => value(b) - value(a))
  return sorted.map((p) => ({
    ...p,
    rank: sorted.findIndex((q) => Math.abs(value(q) - value(p)) < 1e-9) + 1,
    tied: sorted.filter((q) => Math.abs(value(q) - value(p)) < 1e-9).length > 1,
  }))
}

export function buildWrapped({ season, players, matchEntry, events, holeRows }) {

  const idByName = {}
  players.forEach((p) => { if (p.Name) idByName[clean(p.Name)] = p["Player ID"] })
  const active = new Set(Object.keys(idByName).filter((n) => !isSub(n)))

  // Season events, in date order.
  const seasonEvents = events
    .filter((e) => clean(e["Event Name"]))
    .map((e) => ({ ...e, date: parseEventDate(e.Date) }))
    .filter((e) => e.date && e.date.getFullYear() === season)
    .sort((a, b) => a.date - b.date)

  const eventById = {}
  seasonEvents.forEach((e) => { eventById[clean(e["Event ID"])] = e })

  const rows = matchEntry
    .filter((r) => r.Player && r.Contributions !== "" && r.Contributions !== undefined)
    .filter((r) => eventById[clean(r["Event ID"])])
    .map((r) => {
      const event = eventById[clean(r["Event ID"])]
      return {
        name: clean(r.Player),
        eventId: clean(r["Event ID"]),
        event,
        team: clean(r.Team),
        teamScore: num(r["Team Score"]),
        placement: num(r.Placement),
        teams: num(r["Total Teams"]),
        contribution: num(r["Contribution %"]),
        teamContributions: num(r["Team Total Contributions"]),
        points: num(r["Match Ranking Points"]) || 0,
      }
    })

  const playedIds = seasonEvents.map((e) => clean(e["Event ID"])).filter((id) => rows.some((r) => r.eventId === id))
  const played = seasonEvents.filter((e) => playedIds.includes(clean(e["Event ID"])))
  if (!played.length) return null

  const order = Object.fromEntries(playedIds.map((id, i) => [id, i]))

  // Per-player season totals.
  const stats = {}
  rows.forEach((r) => {
    if (!stats[r.name]) stats[r.name] = { name: r.name, id: idByName[r.name], rows: [] }
    stats[r.name].rows.push(r)
  })

  Object.values(stats).forEach((s) => {
    s.rows.sort((a, b) => order[a.eventId] - order[b.eventId])
    s.events = s.rows.length
    s.points = s.rows.reduce((sum, r) => sum + r.points, 0)
    s.rf = s.points / s.events
    s.wins = s.rows.filter((r) => r.placement === 1)
    s.top3 = s.rows.filter((r) => r.placement && r.placement <= 3).length
    s.bigWins = s.wins.filter((r) => isBigEvent(r.event["Event Type"]))
    s.avgFinish = s.rows.reduce((sum, r) => sum + (r.placement || 0), 0) / s.events
    s.best = [...s.rows].sort((a, b) => b.points - a.points)[0]
    let run = 0
    s.top3Streak = 0
    s.rows.forEach((r) => {
      run = r.placement && r.placement <= 3 ? run + 1 : 0
      s.top3Streak = Math.max(s.top3Streak, run)
    })
  })

  const ranked = Object.values(stats).filter((s) => active.has(s.name))

  // Horsewide rank after each played event, to tell the story of the race.
  const rankHistory = {}
  playedIds.forEach((id, i) => {
    const sofar = ranked
      .map((s) => {
        const through = s.rows.filter((r) => order[r.eventId] <= i)
        return through.length ? { name: s.name, rf: through.reduce((t, r) => t + r.points, 0) / through.length } : null
      })
      .filter(Boolean)
    rankBy(sofar, (p) => p.rf).forEach((p) => {
      if (!rankHistory[p.name]) rankHistory[p.name] = []
      rankHistory[p.name].push({ eventId: id, rank: p.rank })
    })
  })

  const standings = rankBy(ranked, (s) => s.rf).map((s) => ({ ...s, history: rankHistory[s.name] || [] }))
  const byName = Object.fromEntries(standings.map((s) => [s.name, s]))

  // Money from the Events tab payouts.
  const winnings = getPlayerWinnings(played)
  standings.forEach((s) => { s.winnings = winnings[s.name] || 0 })

  // Team scorecards (Hole by Hole) for birdies and back nines.
  const playedNames = new Set(played.map((e) => key(e["Event Name"])))
  const cards = holeRows
    .filter((r) => playedNames.has(key(r["Event Name"])))
    .map((r) => {
      const scores = HOLES.map((h) => parseScore(r[`Hole ${h}`]))
      if (scores.some((s) => s === null)) return null
      const event = played.find((e) => key(e["Event Name"]) === key(r["Event Name"]))
      return {
        event,
        names: clean(r.Team).split("/").map(clean).filter(Boolean),
        scores,
        back: scores.slice(9).reduce((a, b) => a + b, 0),
        birdies: scores.filter((s) => s === -1).length,
        eagles: scores.filter((s) => s <= -2).length,
      }
    })
    .filter(Boolean)

  standings.forEach((s) => {
    const mine = cards.filter((c) => c.names.includes(s.name))
    s.cards = mine.length
    s.birdies = mine.reduce((t, c) => t + c.birdies, 0)
    s.eagles = mine.reduce((t, c) => t + c.eagles, 0)
    // Back nines from scramble rounds only (the alt-shot Championship
    // plays a lot higher, so it would skew whoever played it).
    const scr = mine.filter((c) => key(c.event["Event Type"]) !== "championship")
    s.backCards = scr.length
    s.backNine = scr.length ? scr.reduce((t, c) => t + c.back, 0) / scr.length : null
  })

  // Teams: both partners in an event.
  const teams = {}
  rows.forEach((r) => {
    const k = `${r.eventId}|${r.team}`
    if (!teams[k]) teams[k] = { event: r.event, eventId: r.eventId, score: r.teamScore, placement: r.placement, names: [] }
    teams[k].names.push(r.name)
  })
  const teamList = Object.values(teams)

  // ------------------------------------------------------------------
  // Standouts. Each explains why it was awarded.
  // ------------------------------------------------------------------
  const standouts = []
  const names = (top) => joinNames(top.players.map((p) => p.name))
  const add = (item) => item && (item.id === "iron" || item.players.length <= 3) && standouts.push(item)
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`
  const evName = (e) => clean(e["Event Name"])

  const wins = leaders(standings, (s) => s.wins.length, { min: 0 })
  if (wins) add({
    id: "wins", emoji: "🏆", title: "Win Machine", players: wins.players,
    stat: plural(wins.value, "win"),
    text: `${names(wins)} stood in the winner's circle more than anybody, taking ${plural(wins.value, "event")} out of ${played.length}.`,
  })

  const big = leaders(standings, (s) => s.bigWins.length, { min: 0 })
  if (big && (big.value > 1 || big.players.length <= 2)) add({
    id: "big", emoji: "💎", title: "Big-Stage Player", players: big.players,
    stat: plural(big.value, "major win"),
    text: `When the stakes went up, ${names(big)} delivered: ${big.players[0].bigWins.map((r) => evName(r.event)).join(" and ")}${big.players.length > 1 ? " among them" : ""}. Majors and the Championship are worth more, and nobody won more of them.`,
  })

  const money = leaders(standings, (s) => s.winnings, { min: 0 })
  if (money) add({
    id: "money", emoji: "💰", title: "Money Maker", players: money.players,
    stat: `$${money.value.toLocaleString("en-US")}`,
    text: `${names(money)} took home the most prize money of the season, from the per-player payouts of every event won.`,
  })

  const steady = leaders(standings.filter((s) => s.events >= 3), (s) => s.top3 / s.events, { min: 0 })
  if (steady) {
    const p = steady.players[0]
    add({
      id: "steady", emoji: "🎯", title: "Mr. Consistent", players: steady.players,
      stat: `${Math.round(steady.value * 100)}% top 3`,
      text: `${names(steady)} finished in the top three in ${p.top3} of ${p.events} events played, the best top-3 rate on tour${p.top3Streak > 1 ? `, including a run of ${p.top3Streak} straight` : ""}.`,
    })
  }

  const bestRound = leaders(standings, (s) => s.best?.points ?? NaN)
  if (bestRound) {
    const r = bestRound.players[0].best
    add({
      id: "peak", emoji: "🚀", title: "Biggest Single Day", players: bestRound.players,
      stat: `${bestRound.value.toFixed(2)} pts`,
      text: `${names(bestRound)} earned ${bestRound.value.toFixed(2)} ranking points at the ${evName(r.event)}, the most anyone banked in a single event this year.`,
    })
  }

  // Lowest team score to par (scramble events; alt-shot plays differently).
  const scramble = teamList.filter((t) => key(t.event["Event Type"]) !== "championship" && t.score !== null)
  const lowTeam = leaders(scramble, (t) => t.score, { low: true })
  if (lowTeam) {
    const t = lowTeam.players[0]
    const ours = t.names.filter((n) => byName[n])
    add({
      id: "round", emoji: "🔥", title: "Round of the Year", players: ours.map((n) => byName[n]),
      stat: t.score > 0 ? `+${t.score}` : t.score === 0 ? "E" : String(t.score),
      text: `${joinNames(t.names)} posted the lowest team score of the season at the ${evName(t.event)}${t.placement === 1 ? " and won it" : ""}.`,
    })
  }

  const birdies = leaders(standings, (s) => s.birdies, { min: 0 })
  if (birdies) add({
    id: "birdies", emoji: "🐦", title: "Birdie Machine", players: birdies.players,
    stat: plural(birdies.value, "birdie"),
    text: `${names(birdies)} had a hand in more birdies than anyone on tour, counted from every team scorecard of the season.`,
  })

  const closer = leaders(standings.filter((s) => s.backCards >= 2), (s) => s.backNine, { low: true })
  if (closer) add({
    id: "closer", emoji: "🔒", title: "Back-Nine Closer", players: closer.players,
    stat: `${toPar(Number(closer.value.toFixed(1)))} back 9`,
    text: `${names(closer)} owned the back nine, averaging ${toPar(Number(closer.value.toFixed(1)))} on holes 10 through 18 in scramble rounds, the best on tour. That's where tournaments get decided.`,
  })

  // Comeback: from their lowest Horsewide rank of the year to where they
  // finished.
  const climb = leaders(
    standings.filter((s) => s.history.length >= 2),
    (s) => Math.max(...s.history.map((h) => h.rank)) - s.rank,
    { min: 1 },
  )
  if (climb && climb.players.length <= 3) {
    const p = climb.players[0]
    const low = Math.max(...p.history.map((h) => h.rank))
    add({
      id: "climb", emoji: "📈", title: "Comeback Kid", players: climb.players,
      stat: `+${climb.value} spots`,
      text: `${names(climb)} fell as low as ${ordinalShort(low)} in the Horsewide Standings, then fought back to finish ${ordinalShort(p.rank)}. The biggest climb on tour.`,
    })
  }

  // Carry job: highest share of team contributions (Championship is alt
  // shot, an even split, so it isn't counted).
  const shares = standings.map((s) => {
    const counted = s.rows.filter((r) => key(r.event["Event Type"]) !== "championship" && r.teamContributions > 0 && r.contribution !== null)
    return { ...s, shareCount: counted.length, share: counted.length ? counted.reduce((t, r) => t + r.contribution, 0) / counted.length : NaN }
  })
  const carry = leaders(shares.filter((s) => s.shareCount >= 3), (s) => s.share)
  if (carry) add({
    id: "carry", emoji: "🐎", title: "The Workhorse", players: carry.players.map((p) => byName[p.name]),
    stat: `${Math.round(carry.value)}% of shots`,
    text: `${names(carry)} carried the biggest share of their team's contributions, averaging ${Math.round(carry.value)}% of the shots used across the scramble events.`,
  })

  // Hot finish: best Ranking Factor over the last three events played.
  const lastIds = new Set(playedIds.slice(-3))
  const hot = leaders(
    standings.map((s) => {
      const late = s.rows.filter((r) => lastIds.has(r.eventId))
      return { ...s, late: late.length >= 2 ? late.reduce((t, r) => t + r.points, 0) / late.length : NaN }
    }),
    (s) => s.late,
  )
  if (hot && playedIds.length > 3) add({
    id: "hot", emoji: "♨️", title: "Hottest Finish", players: hot.players.map((p) => byName[p.name]),
    stat: `${hot.value.toFixed(2)} RF`,
    text: `Over the last three events of the year, ${names(hot)} averaged ${hot.value.toFixed(2)} ranking points a start, the best closing stretch on tour.`,
  })

  // Dynamic duo: the pair that won the most together (then best avg finish).
  const pairs = {}
  teamList.forEach((t) => {
    const ours = t.names.filter((n) => active.has(n))
    if (ours.length !== 2) return
    const k = [...ours].sort().join(" & ")
    if (!pairs[k]) pairs[k] = { name: k, players: ours, starts: 0, wins: 0, finish: 0 }
    pairs[k].starts += 1
    pairs[k].wins += t.placement === 1 ? 1 : 0
    pairs[k].finish += t.placement || 0
  })
  const duo = leaders(Object.values(pairs), (p) => p.wins * 100 - p.finish / p.starts, { min: 99 })
  if (duo && duo.players.length === 1) {
    const p = duo.players[0]
    add({
      id: "duo", emoji: "🤝", title: "Dynamic Duo", players: p.players.map((n) => byName[n]),
      stat: `${p.wins}-for-${p.starts}`,
      text: `${p.name} were paired up ${plural(p.starts, "time")} and won ${p.wins === p.starts ? "every single one" : plural(p.wins, "time")}. No pairing did more damage together.`,
    })
  }

  const ironmen = standings.filter((s) => s.events === played.length)
  if (ironmen.length && ironmen.length < standings.length) add({
    id: "iron", emoji: "🛡️", title: "Iron Horses", players: ironmen,
    stat: `${played.length} for ${played.length}`,
    text: `${joinNames(ironmen.map((p) => p.name))} teed it up at every single event of ${season}. Perfect attendance.`,
  })

  // ------------------------------------------------------------------
  // Season numbers.
  // ------------------------------------------------------------------
  const winners = new Set(rows.filter((r) => r.placement === 1).map((r) => r.name))
  const totals = {
    events: played.length,
    majors: played.filter((e) => isBigEvent(e["Event Type"])).length,
    players: standings.length,
    teams: teamList.length,
    purse: played.reduce((t, e) => t + (num(e["Total Buy in amount"]) || 0), 0),
    birdies: cards.reduce((t, c) => t + c.birdies, 0),
    eagles: cards.reduce((t, c) => t + c.eagles, 0),
    holes: cards.length * 18,
    winners: winners.size,
    courses: new Set(played.map((e) => key(e.Course))).size,
  }

  const recap = played.map((e) => {
    const id = clean(e["Event ID"])
    const winRows = rows.filter((r) => r.eventId === id && r.placement === 1)
    return {
      id,
      name: evName(e),
      course: clean(e.Course),
      type: clean(e["Event Type"]),
      date: e.date,
      winners: winRows.length ? winRows.map((r) => r.name) : clean(e.Winner).split("/").map(clean).filter(Boolean),
      score: winRows[0]?.teamScore ?? null,
    }
  })

  return { season, standings, standouts, totals, recap, playedIds, idByName }
}

export function ordinalShort(n) {
  const rem = n % 100
  if (rem >= 11 && rem <= 13) return `${n}th`
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`
}

export function toPar(v) {
  if (v === null || v === undefined) return "–"
  return v > 0 ? `+${v}` : v === 0 ? "E" : String(v)
}
