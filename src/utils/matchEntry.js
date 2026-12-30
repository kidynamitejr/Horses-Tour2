import { seasonByEventId, statsSeason } from "./season"

// Season standings for every player: Power Points, ranking points, the
// Ranking Factor average, events played, wins, runner-ups and top 3s.
//
// Added up from each played Match Entry row of that season (Power Score
// Earned, Match Ranking Points, Placement) plus Award Points given for that
// season's events - not from the sheet's running-total columns, which add
// up every event ever played. `season` defaults to the season of the most
// recently played event (see statsSeason).
//
// Without the Events tab attached (matchEntry.events, set by getMatchEntry)
// it falls back to the sheet's running totals.
export function getPlayerSummaries(matchEntry, season) {

  const events = matchEntry.events
  if (!events) return sheetSummaries(matchEntry)

  const year = season ?? statsSeason(matchEntry, events)
  const years = seasonByEventId(events)
  const inSeason = (eventId) => years[String(eventId ?? "").trim()] === year
  const num = (v) => parseFloat(String(v ?? "").replace(/[^0-9.-]/g, "")) || 0

  const summaries = {}
  const blank = () => ({ rank: null, totalPowerScore: 0, rankingPointsTotal: 0, avgRankingPoints: 0, eventsPlayed: 0, wins: 0, runnerUps: 0, topThree: 0 })

  matchEntry.forEach((row) => {

    if (!row.Player) return

    const name = row.Player.trim()

    if (!summaries[name]) summaries[name] = blank()

    if (!row.Contributions || !inSeason(row["Event ID"])) return

    const s = summaries[name]
    const placement = Number(row.Placement)

    s.eventsPlayed += 1
    s.rankingPointsTotal += num(row["Match Ranking Points"])
    s.totalPowerScore += num(row["Power Score Earned"])
    if (placement === 1) s.wins += 1
    if (placement === 2) s.runnerUps += 1
    if (placement >= 1 && placement <= 3) s.topThree += 1

  })

  ;(matchEntry.awards || []).forEach((award) => {
    if (!inSeason(award.event)) return
    const name = Object.keys(summaries).find((n) => n.toLowerCase() === (award.player || "").trim().toLowerCase())
    if (name) summaries[name].totalPowerScore += Number(award.points) || 0
  })

  Object.values(summaries).forEach((s) => {
    s.avgRankingPoints = s.eventsPlayed ? s.rankingPointsTotal / s.eventsPlayed : 0
    s.rankingPointsTotal = Math.round(s.rankingPointsTotal * 100) / 100
    s.totalPowerScore = Math.round(s.totalPowerScore * 100) / 100
  })

  // Rank by Ranking Factor among players who played (subs don't rank).
  const ranked = Object.entries(summaries)
    .filter(([name, s]) => s.eventsPlayed > 0 && !/\(sub\)/i.test(name))
    .sort((a, b) => b[1].avgRankingPoints - a[1].avgRankingPoints)
  ranked.forEach(([, s]) => {
    s.rank = ranked.findIndex(([, q]) => q.avgRankingPoints === s.avgRankingPoints) + 1
  })

  return summaries

}

// The sheet's own running totals (every event ever played). Rank, Total
// Power Score, Ranking Points Total, Events Played, Wins, Runner Ups, and
// Top 3 Finishes repeat identically across every row for a player, so the
// first row found is enough.
function sheetSummaries(matchEntry) {

  const summaries = {}

  matchEntry.forEach((row) => {

    if (!row.Player) return

    const name = row.Player.trim()

    if (summaries[name]) return

    summaries[name] = {
      rank: row["Current Rank"] ? Number(row["Current Rank"]) : null,
      totalPowerScore: row["Total Power Score"] ? Number(row["Total Power Score"]) : 0,
      rankingPointsTotal: row["Ranking Points Total"] ? Number(row["Ranking Points Total"]) : 0,
      avgRankingPoints: row["AVG Ranking Points"] ? Number(row["AVG Ranking Points"]) : 0,
      eventsPlayed: row["Events Played"] ? Number(row["Events Played"]) : 0,
      wins: row.Wins ? Number(row.Wins) : 0,
      runnerUps: row["Runner Ups"] ? Number(row["Runner Ups"]) : 0,
      topThree: row["Top 3 Finishes"] ? Number(row["Top 3 Finishes"]) : 0,
    }

  })

  return summaries

}

// Rows with no Contributions entered yet (a future/unplayed event) still
// carry season-running totals, but shouldn't count as an actually played
// row for things like grouping team scores.
export function getPlayedMatchEntryRows(matchEntry) {
  return matchEntry.filter((row) => row.Player && row.Contributions)
}

// Power points the commissioner awarded for events a player didn't play
// (Admin > Award Points) go on top of the sheet's Total Power Score on each
// of that player's rows. The awards themselves stay on the list as
// `matchEntry.awards` for the player profile.
export function withAwards(matchEntry, awards) {

  const bonus = {}

  awards.forEach((award) => {
    const name = (award.player || "").trim().toLowerCase()
    bonus[name] = (bonus[name] || 0) + (Number(award.points) || 0)
  })

  matchEntry.forEach((row) => {
    const extra = row.Player ? bonus[row.Player.trim().toLowerCase()] : 0
    if (extra) row["Total Power Score"] = String((Number(row["Total Power Score"]) || 0) + extra)
  })

  matchEntry.awards = awards

  return matchEntry

}
