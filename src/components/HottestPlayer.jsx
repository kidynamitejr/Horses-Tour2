import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { getPlayers, getSchedule, getMatchEntry } from "../data/googleSheets"
import { headshotUrl, playerImageFallback } from "../utils/headshot"

function HottestPlayer() {

  const [hottest, setHottest] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {

    async function loadHottestPlayer() {

      try {

        const [players, schedule, matchEntry] = await Promise.all([
          getPlayers(),
          getSchedule(),
          getMatchEntry(),
        ])

        // A played row is one with Contributions filled in - future/
        // unplayed event rows in Match Entry are dragged-down formula
        // rows with blanks there.
        const played = matchEntry.filter((row) => row.Player && row.Contributions)

        if (played.length === 0) {
          setHottest(null)
          return
        }

        const latestEventId = Math.max(
          ...played.map((row) => Number(row["Event ID"]))
        )

        const latestEventRows = played.filter(
          (row) => Number(row["Event ID"]) === latestEventId
        )

        // Everyone on the top score. Teammates who split the points evenly
        // (always in a Championship, which is alt shot) share it.
        const pts = (row) => parseFloat(row["Match Ranking Points"]) || 0
        const best = Math.max(...latestEventRows.map(pts))
        const tops = latestEventRows
          .filter((row) => Math.abs(pts(row) - best) < 1e-9)
          .map((row) => players.find((p) => p.Name.trim().toLowerCase() === row.Player.trim().toLowerCase()))
          .filter(Boolean)

        const event = schedule.find(
          (e) => e["Event ID"] === String(latestEventId)
        )

        setHottest({
          players: tops,
          eventName: event ? event["Event Name"].trim() : `Event ${latestEventId}`,
          pointsEarned: best.toFixed(2),
        })

      } catch (error) {

        console.error("Hottest Player Error:", error)

      } finally {

        setLoading(false)

      }

    }

    loadHottestPlayer()

  }, [])

  if (loading || !hottest || !hottest.players.length) {
    return null
  }

  const { players, eventName, pointsEarned } = hottest

  if (players.length === 1) {
    const [player] = players
    return (
      <Link to={`/player-profile/${player["Player ID"]}`} className="featured-player card">
        <h2>Featured Player</h2>
        <div className="featured-player-content">
          <div className="featured-player-avatar-ring">
            <img src={headshotUrl(player["Player ID"])} alt={player.Name} className="featured-player-image" onError={playerImageFallback} />
          </div>
          <div>
            <h3>{player.Name}</h3>
            <p>Top Scorer at {eventName}</p>
            <span className="featured-player-points-pill">{pointsEarned} pts earned</span>
            <span className="featured-player-cta">View Full Profile →</span>
          </div>
        </div>
      </Link>
    )
  }

  // A shared top score: both teammates (or everyone tied) get the spot.
  const names = players.map((p) => p.Name)
  const joined = names.length === 2 ? names.join(" & ") : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`

  return (
    <div className="featured-player card is-shared">
      <h2>Featured Players</h2>
      <div className="featured-player-content">
        <div className="featured-player-duo">
          {players.map((player) => (
            <Link key={player["Player ID"]} to={`/player-profile/${player["Player ID"]}`} className="featured-player-avatar-ring">
              <img src={headshotUrl(player["Player ID"])} alt={player.Name} className="featured-player-image" onError={playerImageFallback} />
            </Link>
          ))}
        </div>
        <div>
          <h3>{joined}</h3>
          <p>Shared the top score at {eventName}</p>
          <span className="featured-player-points-pill">{pointsEarned} pts each</span>
          <span className="featured-player-cta featured-player-links">
            {players.map((player) => (
              <Link key={player["Player ID"]} to={`/player-profile/${player["Player ID"]}`}>
                {player.Name.split(" ")[0]}'s profile →
              </Link>
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}

export default HottestPlayer
