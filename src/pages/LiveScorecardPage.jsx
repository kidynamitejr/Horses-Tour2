import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import Headshot from "../components/Headshot"
import LiveHighlights from "../components/LiveHighlights"
import LiveScorecardGrid from "../components/LiveScorecardGrid"
import {
  clearDraft,
  flushQueue,
  liveScoringReady,
  pendingSaves,
  readDraft,
  saveHole,
  submitCard,
  takeRejection,
  writeDraft,
} from "../data/liveScoring"
import { formatToPar, isChampionshipEvent, isSubmitted, parseEventDate, summarizeCard, teamCard, useLiveEvent } from "../utils/liveEvent"

const RETRY_MS = 15000

const RESULT_NAMES = { "-3": "Albatross", "-2": "Eagle", "-1": "Birdie", 0: "Par", 1: "Bogey", 2: "Double bogey", 3: "Triple bogey" }

function resultName(strokes, par) {
  if (!par) return ""
  if (strokes === 1) return "Hole in one!"
  const diff = strokes - par
  return RESULT_NAMES[diff] || `+${diff}`
}

function Stepper({ value, onChange, step = 1, min = 0, max = 15, size = "lg", label }) {
  return (
    <div className={`lsc-stepper lsc-stepper-${size}`}>
      <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`Less ${label}`}>
        −
      </button>
      <output aria-label={label}>{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`More ${label}`}>
        +
      </button>
    </div>
  )
}

// The entry panel for one hole. It's re-mounted (via key) whenever the
// selected hole changes, so its draft starts from that hole's saved score.
function HoleEditor({ eventId, team, hole, par, players, playerIds, saved, onSave, onClear, altShot }) {
  // Unsaved +/- changes are kept on the phone, so backing out of the page
  // and coming back picks up where you left off.
  const [draft] = useState(() => readDraft(eventId, team, hole))
  const [strokes, setStrokesState] = useState(draft?.strokes ?? (saved.strokes || par || 4))
  const [contributions, setContributionsState] = useState(draft?.contributions ?? (saved.contributions || [0, 0]))
  const [unsaved, setUnsaved] = useState(Boolean(draft))

  const remember = (nextStrokes, nextContributions) => {
    writeDraft(eventId, team, hole, { strokes: nextStrokes, contributions: nextContributions })
    setUnsaved(true)
  }

  const setStrokes = (value) => {
    setStrokesState(value)
    remember(value, contributions)
  }

  const setContribution = (index, value) => {
    const next = contributions.map((v, i) => (i === index ? value : v))
    setContributionsState(next)
    remember(strokes, next)
  }

  return (
    <section className="lsc-editor">
      <div className="lsc-editor-head">
        <div>
          <span className="lsc-editor-eyebrow">Hole</span>
          <b className="lsc-editor-hole">{hole + 1}</b>
        </div>
        <div className="lsc-editor-par">
          <span>Par</span>
          <b>{par || "-"}</b>
        </div>
      </div>

      <div className="lsc-editor-score">
        <span className="lsc-editor-label">Team score</span>
        <Stepper value={strokes} onChange={setStrokes} min={1} max={15} label="strokes" />
        <span className="lsc-editor-result">{resultName(strokes, par)}</span>
      </div>

      {altShot ? (
        <p className="lsc-editor-contrib">Alt shot - contributions don't count, points split 50-50.</p>
      ) : <div className="lsc-editor-contrib">
        <span className="lsc-editor-label">Shot contributions</span>
        <p>How many of the team's shots on this hole came from each player.</p>
        {players.map((name, i) => (
          <div key={name} className="lsc-contrib-row">
            <span className="lsc-contrib-player">
              <Headshot id={playerIds[name]} />
              {name}
            </span>
            <Stepper
              value={contributions[i] || 0}
              onChange={(v) => setContribution(i, v)}
              max={strokes}
              size="sm"
              label={`${name} contributions`}
            />
          </div>
        ))}
      </div>}

      {unsaved && <p className="lsc-unsaved">Not saved yet - tap Save to send this hole.</p>}

      <button
        type="button"
        className="lsc-save"
        onClick={() => {
          clearDraft(eventId, team, hole)
          onSave({ strokes, contributions })
        }}
      >
        Save hole {hole + 1}
      </button>
      {saved.strokes ? (
        <button
          type="button"
          className="lsc-clear"
          onClick={() => {
            if (!window.confirm(`Clear the score for hole ${hole + 1}? This removes it for your partner too.`)) return
            clearDraft(eventId, team, hole)
            onClear()
          }}
        >
          Clear this hole
        </button>
      ) : null}
    </section>
  )
}

function LiveScorecardPage() {
  const { eventId, team: letter } = useParams()
  const live = useLiveEvent(eventId)
  const { event, course, eventName, date, editable, practice, teams, playerIds, state, pars, error, refresh } = live
  const team = teams.find((t) => t.letter === letter)

  const [selected, setSelected] = useState(null)
  const [version, setVersion] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState("")

  // Re-send anything queued (no signal) every 15 seconds and when the
  // phone comes back online, then pick up the teammate's entries too.
  useEffect(() => {
    const retry = () => flushQueue().then(() => {
      const refused = takeRejection()
      if (refused) setMessage(refused)
      setVersion((v) => v + 1)
      return refresh()
    })
    // Send anything left over from last time straight away.
    flushQueue().then(() => setVersion((v) => v + 1))
    const timer = setInterval(retry, RETRY_MS)
    window.addEventListener("online", retry)
    document.addEventListener("visibilitychange", retry)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", retry)
      document.removeEventListener("visibilitychange", retry)
    }
  }, [refresh])

  if (!liveScoringReady) {
    return (
      <div className="live-page">
        <section className="live-empty">
          <h2>Live scoring is almost ready</h2>
          <p>Scorecards will open here once live scoring is connected to the tour's Google Sheet.</p>
        </section>
      </div>
    )
  }

  if (!event || !team) {
    return (
      <div className="live-page">
        <p className="live-empty-row">{live.loading || teams.length === 0 ? "Loading scorecard..." : "This team isn't in this event."}</p>
        <Link to="/live" className="lsc-back">← Live leaderboard</Link>
      </div>
    )
  }

  const card = teamCard(live, team)
  const summary = summarizeCard(card, pars)
  const firstEmpty = card.strokes.findIndex((s) => !s)
  const hole = selected ?? (firstEmpty === -1 ? 17 : firstEmpty)
  const pending = pendingSaves(eventId, letter).length
  const submitted = isSubmitted(state, team)
  const complete = firstEmpty === -1

  const basePayload = { event: eventId, team: letter, course, date, players: team.players }

  // Scores can only be changed on game day - the Google script enforces
  // this too, so a locked card can't be edited from anywhere.
  const eventDay = parseEventDate(date)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const upcoming = eventDay && eventDay > today

  function save({ strokes, contributions }) {
    setMessage("")
    const done = saveHole({ ...basePayload, hole: hole + 1, strokes, contributions })
    setVersion((v) => v + 1)
    // Move on to the next hole that still needs a score.
    const next = card.strokes.findIndex((s, i) => !s && i !== hole)
    setSelected(next === -1 ? hole : next)
    done.then(() => {
      const refused = takeRejection()
      if (refused) setMessage(refused)
      setVersion((v) => v + 1)
      refresh()
    })
  }

  function clear() {
    saveHole({ ...basePayload, hole: hole + 1, strokes: null, contributions: [0, 0] })
      .then(() => refresh())
    setVersion((v) => v + 1)
  }

  async function submit() {
    if (!window.confirm(`Submit ${team.label}'s final card? It will be added to Hole by Hole and Match Entry.`)) return
    setSubmitting(true)
    setMessage("")
    try {
      const left = await flushQueue()
      if (left > 0) throw new Error("Some holes haven't sent yet - try again when you have signal.")
      await submitCard({ ...basePayload, eventName })
      await refresh()
      setMessage("Card submitted to Hole by Hole and Match Entry. Nice round!")
    } catch (err) {
      setMessage(err.message || "Couldn't submit the card.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="live-page lsc-page" data-version={version}>

      <Link to={`/live?event=${eventId}`} className="lsc-back">← Live leaderboard</Link>

      <section className="lsc-team">
        <div className="lsc-team-heads">
          {team.players.map((p) => <Headshot key={p} id={playerIds[p]} />)}
        </div>
        <div className="lsc-team-info">
          <span>{team.label} · {eventName}</span>
          <h2>{team.players.join(" & ")}</h2>
        </div>
        <div className="lsc-team-score">
          <b className={summary.toPar < 0 ? "is-under" : ""}>{summary.thru ? formatToPar(summary.toPar ?? summary.total) : "E"}</b>
          <span>{summary.thru === 18 ? "Final" : `Thru ${summary.thru}`}</span>
        </div>
      </section>

      {editable ? (
        <p className="lsc-shared">
          Shared team card · {team.players.map((p) => p.split(" ")[0]).join(" and ")} can both update any hole. Tap a hole to edit it.
        </p>
      ) : state ? (
        <p className="lsc-locked">
          🔒 {upcoming
            ? `This card opens on game day (${date}).`
            : "This round is closed - scores are final and can't be changed."}
        </p>
      ) : null}

      <LiveHighlights scores={state?.scores} teams={teams} pars={pars} playerIds={playerIds} current={letter} />

      <LiveScorecardGrid
        pars={pars}
        strokes={card.strokes}
        players={team.players}
        contributions={isChampionshipEvent(event) ? null : card.contributions}
        contributionTotals={isChampionshipEvent(event) ? null : card.contributionTotals}
        selected={editable ? hole : null}
        onSelect={editable ? setSelected : null}
      />

      {editable && <p className={`lsc-sync${pending ? " is-pending" : ""}`}>
        {pending
          ? `${pending} hole${pending > 1 ? "s" : ""} saved on this phone - will send automatically${error ? " when you have signal" : ""}`
          : error || "All scores saved"}
      </p>}

      {message && !editable && <p className="lsc-message">{message}</p>}

      {editable && <HoleEditor
        key={`${hole}-${card.strokes[hole] ?? "x"}`}
        eventId={eventId}
        team={letter}
        hole={hole}
        par={pars?.[hole]}
        players={team.players}
        playerIds={playerIds}
        saved={{ strokes: card.strokes[hole], contributions: card.contributions?.[hole] }}
        onSave={save}
        onClear={clear}
        altShot={isChampionshipEvent(event)}
      />}

      {editable && practice && (
        <p className="lsc-locked">Practice card - not counted and can't be submitted.</p>
      )}

      {editable && !practice && <section className="lsc-submit">
        {submitted && <p className="lsc-submitted">✓ Card submitted{complete ? " - resubmit if you fix a hole" : ""}</p>}
        <button type="button" className="lsc-submit-btn" disabled={!complete || !pars || submitting} onClick={submit}>
          {submitting ? "Submitting..." : submitted ? "Resubmit final card" : "Submit final card"}
        </button>
        {!complete && <small>Enter all 18 holes to submit.</small>}
        {complete && !pars && <small>Pars for this course need to be added before submitting.</small>}
        {message && <p className="lsc-message">{message}</p>}
      </section>}

    </div>
  )
}

export default LiveScorecardPage
