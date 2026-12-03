// Live scoring talks to a Google Apps Script web app attached to the tour's
// Google Sheet (scripts/live-scoring.gs). Reads are plain GETs; writes are
// POSTed as text/plain so the browser doesn't need a CORS preflight.
//
// Saves made with no signal (common on a course) are queued in
// localStorage and re-sent automatically.

import { LIVE_SCORING_URL } from "../siteConfig"

const QUEUE_KEY = "ht-live-queue"
const MOCK_KEY = "ht-live-mock"

// Always-open test event - never written to Hole by Hole.
export const PRACTICE_ID = "practice"

export const LOCKED_MESSAGE = "This round is locked - scores can only be entered on the day of the event."

// While developing locally without a deployed script, scores are kept in
// this browser only so the pages can still be tried out.
const useMock = !LIVE_SCORING_URL && import.meta.env.DEV

export const liveScoringReady = Boolean(LIVE_SCORING_URL) || useMock

// Last scores loaded for an event, kept on the phone so the card still
// shows (and can be added to) when there's no signal.
export function readCachedState(eventId) {
  return readStore(`ht-live-state-${eventId}`, null)
}

function cacheState(eventId, data) {
  writeStore(`ht-live-state-${eventId}`, data)
}

// A hole's +/- changes that haven't been saved yet, so backing out of the
// page doesn't lose them.
function draftKey(eventId, team, hole) {
  return `ht-live-draft-${eventId}-${team}-${hole}`
}

export function readDraft(eventId, team, hole) {
  return readStore(draftKey(eventId, team, hole), null)
}

export function writeDraft(eventId, team, hole, draft) {
  writeStore(draftKey(eventId, team, hole), draft)
}

export function clearDraft(eventId, team, hole) {
  try {
    localStorage.removeItem(draftKey(eventId, team, hole))
  } catch {
    // Storage blocked - nothing to clear.
  }
}

function readStore(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked - nothing more we can do.
  }
}

// ---- Mock backend (dev only) ----

const MOCK_PARS = {
  "santa maria": [4, 3, 5, 4, 3, 4, 5, 4, 4, 4, 3, 4, 4, 4, 5, 4, 3, 5],
  "the island": [4, 5, 3, 4, 4, 4, 5, 3, 4, 4, 4, 5, 3, 4, 4, 3, 4, 5],
  "city park": [3, 4, 4, 4, 3, 4, 4, 3, 3, 3, 4, 4, 4, 3, 4, 4, 3, 3],
  "j.s. clark": [4, 5, 4, 3, 3, 4, 4, 4, 5, 4, 5, 4, 3, 3, 4, 4, 4, 5],
  "copper mill": [5, 3, 4, 5, 4, 3, 4, 3, 5, 4, 3, 5, 3, 5, 3, 4, 4, 5],
  "oak knoll": [4, 4, 4, 3, 5, 3, 5, 3, 5, 4, 4, 4, 3, 4, 4, 4, 4, 5],
  "beaver creek": [4, 5, 3, 4, 4, 5, 4, 3, 4, 4, 5, 4, 5, 4, 3, 4, 3, 4],
}

function mockIsGameDay(date) {
  const parts = (date || "").split("/").map(Number)
  if (parts.length !== 3) return false
  const day = new Date(parts[2] < 100 ? 2000 + parts[2] : parts[2], parts[0] - 1, parts[1])
  return day.toDateString() === new Date().toDateString()
}

function mockRequest(payload) {
  const db = readStore(MOCK_KEY, { scores: [], submitted: {} })
  const open = payload.event === PRACTICE_ID || mockIsGameDay(payload.date)
  if (payload.action === "saveNews") return { ok: true, id: payload.id || String(Date.now()), image: payload.image || "" }
  if (payload.action === "deleteNews" || payload.action === "adminCheck") return { ok: true }
  if (payload.action === "setTeams" || payload.action === "planTeams") {
    return { ok: true, added: payload.assignments.map((x) => `${x.player} (team ${x.team})`), updated: [], copiedValues: [], copiedFromRow: 1 }
  }
  if (payload.action === "clearPractice") {
    db.scores = db.scores.filter((s) => s.event !== PRACTICE_ID)
    writeStore(MOCK_KEY, db)
    return { ok: true }
  }
  if (payload.action !== "state" && !open) {
    return { ok: false, locked: true, error: LOCKED_MESSAGE }
  }
  if (payload.action === "state") {
    return {
      ok: true,
      editable: open,
      pars: MOCK_PARS[payload.course.trim().toLowerCase()] || Array(18).fill(4),
      scores: db.scores.filter((s) => s.event === payload.event),
      submitted: db.submitted[payload.event] || [],
    }
  }
  if (payload.action === "save") {
    db.scores = db.scores.filter((s) => !(s.event === payload.event && s.team === payload.team && s.hole === payload.hole))
    if (payload.strokes != null) {
      db.scores.push({
        event: payload.event,
        team: payload.team,
        hole: payload.hole,
        strokes: payload.strokes,
        contributions: payload.contributions,
        players: payload.players,
      })
    }
  }
  if (payload.action === "submit") {
    db.submitted[payload.event] = [...new Set([...(db.submitted[payload.event] || []), payload.team])]
  }
  if (payload.action === "submitAll") {
    const teams = [...new Set(db.scores.filter((s) => s.event === payload.event).map((s) => s.team))]
    const done = teams.filter((t) => db.scores.filter((s) => s.event === payload.event && s.team === t).length === 18)
    db.submitted[payload.event] = [...new Set([...(db.submitted[payload.event] || []), ...done])]
    writeStore(MOCK_KEY, db)
    return {
      ok: true,
      submitted: done,
      unfinished: teams.filter((t) => !done.includes(t)).map((t) => ({
        team: t,
        holes: db.scores.filter((s) => s.event === payload.event && s.team === t).length,
      })),
      missingPlayers: [],
      matchEntry: [],
    }
  }
  writeStore(MOCK_KEY, db)
  return { ok: true }
}

// ---- Requests ----

export async function getLiveState({ eventId, course, eventName, date }) {
  if (useMock) return mockRequest({ action: "state", event: eventId, course, eventName, date })

  const params = new URLSearchParams({ action: "state", event: eventId, course, eventName, t: Date.now() })
  const response = await fetchWithTimeout(`${LIVE_SCORING_URL}?${params}`)
  const data = await response.json()
  if (!data.ok) throw new Error(data.error || "Couldn't load live scores")
  cacheState(eventId, data)
  return data
}

// Weak signal can leave a request hanging for minutes, which would hold
// up every retry behind it - give up after 20 seconds instead.
function fetchWithTimeout(url, options = {}, ms = 20000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer))
}

// A request the server answered with ok: false. `locked` means the round
// is closed, so retrying will never work; anything else (the sheet was
// busy, a Google hiccup) is worth trying again.
class RejectedError extends Error {
  constructor(message, locked = false) {
    super(message)
    this.locked = locked
  }
}

// The server refused an Admin request (wrong / missing admin password).
export class AdminError extends Error {}

// ---- Admin sign-in ----
// The password is checked by the Apps Script (it isn't in this public
// code). Once it works it's remembered on this device and sent with each
// request until "Sign out".
const ADMIN_KEY = "ht-admin"

export function getAdminPassword() {
  try {
    return localStorage.getItem(ADMIN_KEY) || ""
  } catch {
    return ""
  }
}

export async function adminSignIn(password) {
  if (useMock) {
    writeStoreRaw(ADMIN_KEY, password)
    return true
  }
  await post({ action: "adminCheck", password })
  writeStoreRaw(ADMIN_KEY, password)
  return true
}

export function adminSignOut() {
  try {
    localStorage.removeItem(ADMIN_KEY)
  } catch {
    // Nothing stored.
  }
}

function writeStoreRaw(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage blocked - they'll be asked again next time.
  }
}

async function post(payload, timeoutMs) {
  if (useMock) {
    const result = mockRequest(payload)
    if (!result.ok) throw new RejectedError(result.error, Boolean(result.locked))
    return result
  }

  const password = payload.password ?? getAdminPassword()
  const response = await fetchWithTimeout(LIVE_SCORING_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(password ? { ...payload, password } : payload),
  }, timeoutMs)
  const data = await response.json()
  if (!data.ok) {
    if (data.admin) throw new AdminError(data.error || "Admin sign-in needed")
    throw new RejectedError(data.error || "Couldn't save", Boolean(data.locked))
  }
  return data
}

// Queue a hole save, replacing any unsent save for the same hole, then
// try to send everything waiting.
export function saveHole(payload) {
  const queue = readStore(QUEUE_KEY, []).filter(
    (q) => !(q.event === payload.event && q.team === payload.team && q.hole === payload.hole)
  )
  queue.push({ action: "save", id: `${Date.now()}-${Math.random()}`, ...payload })
  writeStore(QUEUE_KEY, queue)
  return flushQueue()
}

let flushing = null
let lastRejection = ""

// Why the server last refused a queued save (shown on the scorecard).
export function takeRejection() {
  const message = lastRejection
  lastRejection = ""
  return message
}

// Sends queued saves one at a time. Only one send runs at once; callers
// share it. (`flushing` is cleared in .finally, which always runs after
// the assignment - clearing it inside the async body could happen before
// the assignment when the queue is empty, leaving it stuck forever.)
export function flushQueue() {
  if (!flushing) {
    flushing = sendQueued().finally(() => {
      flushing = null
    })
  }
  return flushing
}

async function sendQueued() {
  const tried = new Set()
  for (;;) {
    const item = readStore(QUEUE_KEY, []).find((q) => !tried.has(q.id))
    if (!item) break
    tried.add(item.id)
    const { id, ...payload } = item
    try {
      await post(payload)
    } catch (err) {
      // No signal: stop and try everything again later.
      if (!(err instanceof RejectedError)) break
      if (!err.locked) {
        // The sheet couldn't take it this time (busy, Google error). Keep
        // it queued so it's re-sent, and carry on with the other holes.
        lastRejection = `Hole ${payload.hole} didn't save yet (${err.message}) - it will keep retrying.`
        continue
      }
      // Round locked: drop it so it doesn't sit in the queue forever.
      lastRejection = err.message
    }
    // Re-read in case a newer save was queued while this one was sending
    // (that one has a new id, so it stays).
    writeStore(QUEUE_KEY, readStore(QUEUE_KEY, []).filter((q) => q.id !== id))
  }
  return readStore(QUEUE_KEY, []).length
}

export function pendingSaves(eventId, team) {
  return readStore(QUEUE_KEY, []).filter((q) => q.event === eventId && q.team === team)
}

export function submitCard(payload) {
  return post({ action: "submit", ...payload })
}

// Submits every team with all 18 holes entered (for when someone forgets).
export function submitAll(payload) {
  return post({ action: "submitAll", ...payload })
}

// Sets up Match Entry for an upcoming event (team letters, plus new rows
// for players without one). planTeams only reports what would change.
export function setTeams(payload) {
  return post({ action: "setTeams", ...payload })
}

export async function planTeams(payload) {
  try {
    return await post({ action: "planTeams", ...payload })
  } catch (err) {
    if (/unknown action/i.test(err.message)) {
      throw new Error("Update the Google Apps Script (Deploy > Manage deployments > New version) to save teams.", { cause: err })
    }
    throw err
  }
}

// Who's playing in an upcoming event (the sheet's Matchmaking tab).
export async function getAttendance(eventId) {
  if (useMock) return readStore(`ht-mock-attendance-${eventId}`, { statuses: {}, subFor: "", subName: "" })
  const params = new URLSearchParams({ action: "attendance", event: eventId, t: Date.now() })
  const response = await fetchWithTimeout(`${LIVE_SCORING_URL}?${params}`)
  const data = await response.json()
  if (!data.ok) throw new Error(data.error || "Couldn't load who's playing")
  return data.attendance
}

export function saveAttendance(payload) {
  if (useMock) {
    writeStore(`ht-mock-attendance-${payload.event}`, payload)
    return Promise.resolve({ ok: true })
  }
  return post({ action: "saveAttendance", ...payload })
}

// Saves a photo (base64 JPEG) to the tour's Google Drive and the Gallery
// tab. Uploads get longer than other requests on a slow connection.
export async function uploadPhoto(payload) {
  if (useMock) {
    return { ok: true, photo: { id: Date.now(), url: `data:image/jpeg;base64,${payload.data}` } }
  }
  return post({ action: "uploadPhoto", ...payload }, 90000)
}

// Sponsor stats: one anonymous view / click per ad per browser session
// (so refreshing doesn't inflate the numbers). The visit is only marked as
// counted once the sheet confirms it, so a failed send is retried on the
// next page view. Not counted while developing locally.
const adPending = new Set()

export function trackAd(kind, ad) {
  if (!LIVE_SCORING_URL || import.meta.env.DEV) return
  const id = String(ad["Advertisement #"] || "").trim()
  if (!id) return
  const key = `ht-ad-${kind}-${id}`
  try {
    if (sessionStorage.getItem(key)) return
  } catch {
    // Storage blocked - count it anyway.
  }
  if (adPending.has(key)) return
  adPending.add(key)
  post({ action: "adEvent", kind, ad: id, title: (ad["Advertisement Title"] || "").trim() })
    .then(() => {
      try {
        sessionStorage.setItem(key, "1")
      } catch {
        // Storage blocked - nothing to remember.
      }
    })
    .catch(() => {})
    .finally(() => adPending.delete(key))
}

// { rows: monthly counts, clicks: [{ at: ISO time, ad }] newest first }
export async function getAdStats() {
  if (useMock) return { rows: [], clicks: [] }
  const data = await post({ action: "adStats" })
  if (!Array.isArray(data.rows)) throw new Error("Sponsor stats need the latest Google Apps Script.")
  return { rows: data.rows, clicks: data.clicks || [] }
}

// Clears view / click history for one ad (pass its Advertisement #) or all.
export function clearAdStats(ad = "") {
  if (useMock) return Promise.resolve({ ok: true })
  return post({ action: "clearAdStats", ad })
}

// Admin: delete a Gallery photo (its row and its file).
export function deletePhoto(id) {
  if (useMock) return Promise.resolve({ ok: true })
  return post({ action: "deletePhoto", id })
}

// ---- Admin editors (Events, Players, Sponsors, Rules) ----
// Rows come fresh from the sheet: { header, key, rows: [{ fields, formulas }] }
export function adminData(sheet) {
  if (useMock) return Promise.resolve({ ok: true, header: [], key: "", rows: [] })
  return post({ action: "adminData", sheet })
}

// key = the row's ID to update it, or "" to add a new row (ID assigned).
export function saveAdminRow(sheet, key, fields) {
  if (useMock) return Promise.resolve({ ok: true, key: key || String(Date.now()) })
  return post({ action: "saveAdminRow", sheet, key, fields })
}

export function deleteAdminRow(sheet, key) {
  if (useMock) return Promise.resolve({ ok: true })
  return post({ action: "deleteAdminRow", sheet, key })
}

export async function getAllPars() {
  if (useMock) return []
  return (await post({ action: "allPars" })).courses || []
}

export function savePars(course, pars) {
  if (useMock) return Promise.resolve({ ok: true })
  return post({ action: "savePars", course, pars })
}

// kind: "winner" | "ad" (returns { url }) or "headshot" (saved into the site).
export function uploadAsset(payload) {
  if (useMock) return Promise.resolve({ ok: true, url: `data:image/jpeg;base64,${payload.data}` })
  return post({ action: "uploadAsset", ...payload }, 90000)
}

// Fix a scorecard for any round, even a locked one (Admin).
export function adminSaveCard(payload) {
  if (useMock) return Promise.resolve({ ok: true, submitted: true })
  return post({ action: "adminSaveCard", ...payload }, 90000)
}

// Mark a player as a no-show for an event (out: true), or undo it (Admin).
// The teams stay as they are; the round counts for the teammate only.
export function setNoShow(payload) {
  if (useMock) return Promise.resolve({ ok: true })
  return post({ action: "setNoShow", ...payload }, 60000)
}

// ---- Site settings (announcement banner) ----
const SETTINGS_CACHE = "ht-settings"

// Public. Cached for 2 minutes per visit so every page doesn't wait on it.
export async function getSettings({ fresh = false } = {}) {
  if (!LIVE_SCORING_URL) return {}
  if (!fresh) {
    try {
      const cached = JSON.parse(sessionStorage.getItem(SETTINGS_CACHE))
      if (cached && Date.now() - cached.at < 120000) return cached.settings
    } catch {
      // No cache - load it.
    }
  }
  const response = await fetchWithTimeout(`${LIVE_SCORING_URL}?action=settings&t=${Date.now()}`)
  const data = await response.json()
  const settings = data.settings || {}
  try {
    sessionStorage.setItem(SETTINGS_CACHE, JSON.stringify({ at: Date.now(), settings }))
  } catch {
    // Not cached - fine.
  }
  return settings
}

export async function saveSettings(values) {
  if (useMock) return { ok: true }
  const result = await post({ action: "saveSettings", values })
  try {
    sessionStorage.removeItem(SETTINGS_CACHE)
  } catch {
    // Nothing cached.
  }
  return result
}

// ---- News (Admin) ----
// News tab: Article ID | Date | Headline | Image | Article | Featured
export function saveNews(article) {
  return post({ action: "saveNews", ...article }, 90000)
}

export function deleteNews(id) {
  return post({ action: "deleteNews", id })
}

export function clearPractice() {
  return post({ action: "clearPractice" })
}

// ---- Awarded power points (Admin > Award Points) ----
// Points given to a player for an event they didn't play, from the sheet's
// Awarded Points tab: [{ id, event, player, points, reason, awarded }].
const AWARDS_CACHE = "ht-awards"

// Public. Cached for 2 minutes per visit like the settings; if the script
// can't be reached the site carries on without them.
export async function getAwards({ fresh = false } = {}) {
  if (!LIVE_SCORING_URL) return []
  if (!fresh) {
    try {
      const cached = JSON.parse(sessionStorage.getItem(AWARDS_CACHE))
      if (cached && Date.now() - cached.at < 120000) return cached.awards
    } catch {
      // No cache - load it.
    }
  }
  const response = await fetchWithTimeout(`${LIVE_SCORING_URL}?action=awards&t=${Date.now()}`, {}, 10000)
  const data = await response.json()
  if (!Array.isArray(data.awards)) throw new Error("Awarding points needs the latest Google Apps Script.")
  try {
    sessionStorage.setItem(AWARDS_CACHE, JSON.stringify({ at: Date.now(), awards: data.awards }))
  } catch {
    // Not cached - fine.
  }
  return data.awards
}

function forgetAwards() {
  try {
    sessionStorage.removeItem(AWARDS_CACHE)
  } catch {
    // Nothing cached.
  }
}

// id = an existing award to change it, or "" to add one.
export async function saveAward(award) {
  if (useMock) return { ok: true, id: award.id || String(Date.now()) }
  const result = await post({ action: "saveAward", ...award })
  forgetAwards()
  return result
}

export async function deleteAward(id) {
  if (useMock) return { ok: true }
  const result = await post({ action: "deleteAward", id })
  forgetAwards()
  return result
}

// ---- Phone alerts (Admin > Notifications) ----

// { problems: [...], phones } - what's wrong with the Firebase setup, and
// how many phones have alerts on.
export async function getAlertsStatus() {
  if (useMock) return { ok: true, problems: [], phones: 0 }
  return post({ action: "alertsStatus" })
}

// Sends to every phone with alerts on. Resolves to { sent, removed }.
export async function sendNotification(payload) {
  if (useMock) return { ok: true, sent: 0, removed: 0 }
  return post({ action: "sendNotification", ...payload }, 60000)
}
