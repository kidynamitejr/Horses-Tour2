// Seasons are calendar years, taken from each event's Date on the Events tab.

// "M/D/YY" or "M/D/YYYY" -> Date (by hand: browsers disagree on 2-digit years).
export function eventDate(text) {
  const parts = String(text || "").split("/").map((p) => p.trim())
  if (parts.length !== 3) return null
  const year = parts[2].length === 2 ? 2000 + Number(parts[2]) : Number(parts[2])
  const date = new Date(year, Number(parts[0]) - 1, Number(parts[1]))
  return isNaN(date) ? null : date
}

// Event ID -> season year.
export function seasonByEventId(events) {
  const map = {}
  ;(events || []).forEach((e) => {
    const date = eventDate(e.Date)
    if (date && e["Event ID"]) map[String(e["Event ID"]).trim()] = date.getFullYear()
  })
  return map
}

const isPlayedRow = (row) => row.Player && row.Contributions

// The season standings are about: the year of the most recently played
// event, so the final 2026 standings stay up until the first 2027 event is
// played. Falls back to the current year.
export function statsSeason(matchEntry, events) {
  const years = seasonByEventId(events)
  const played = (matchEntry || []).filter(isPlayedRow).map((r) => years[String(r["Event ID"]).trim()]).filter(Boolean)
  return played.length ? Math.max(...played) : new Date().getFullYear()
}

// Every season that has at least one played event, oldest first.
export function playedSeasons(matchEntry, events) {
  const years = seasonByEventId(events)
  return [...new Set((matchEntry || []).filter(isPlayedRow).map((r) => years[String(r["Event ID"]).trim()]).filter(Boolean))].sort()
}

// The season on the calendar: the year of the next unplayed event, or the
// latest season once everything is played.
export function scheduleSeason(events) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dated = (events || [])
    .filter((e) => e["Event Name"])
    .map((e) => ({ date: eventDate(e.Date), played: /played/i.test(e.Status || "") }))
    .filter((e) => e.date)
    .sort((a, b) => a.date - b.date)
  const next = dated.find((e) => !e.played && e.date >= today)
  if (next) return next.date.getFullYear()
  return dated.length ? dated[dated.length - 1].date.getFullYear() : today.getFullYear()
}

export function eventsInSeason(events, season) {
  return (events || []).filter((e) => e["Event Name"] && eventDate(e.Date)?.getFullYear() === season)
}
