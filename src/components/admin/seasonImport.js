// One-time season import for Admin > Events: the 2027 tour schedule, all on
// the last Sunday of the month. The "Add 2027 schedule" button disappears
// once any 2027 event is on the Events tab.
//
// Names carry "2027" in front because Hole by Hole and live scoring match
// events by name, and several 2027 events repeat 2026 names.

export const IMPORT_SEASON = 2027

const regular = { "Event Type": "Regular", "Buy in": "$25" }
const major = { "Event Type": "Major", "Buy in": "$50" }
const championship = { "Event Type": "Championship", "Buy in": "$50" }

export const SEASON_EVENTS = [
  { "Event Name": "2027 J.S. Clark Open", Date: "1/31/27", Course: "J.S. Clark", Address: "2301 Thomas Rd, Baton Rouge, LA 70807", ...regular },
  { "Event Name": "2027 False River Rundown", Date: "2/28/27", Course: "False River", Address: "13875 Patin Dyke Rd, Ventress, LA 70783", ...regular },
  { "Event Name": "2027 Horses Masters", Date: "3/28/27", Course: "Carter Plantation", Address: "23400 Blackberry Walk, Springfield, LA 70462", ...major },
  { "Event Name": "2027 Webble Beach Pro-Am", Date: "4/25/27", Course: "Webb Memorial", Address: "1351 Country Club Dr, Baton Rouge, LA 70806", ...regular },
  { "Event Name": "2027 Copper Cup", Date: "5/30/27", Course: "Copper Mill", Address: "2100 Coppermill Blvd, Zachary, LA 70791", ...regular },
  { "Event Name": "2027 Summer Championship", Date: "6/27/27", Course: "English Turn", Address: "1 Clubhouse Dr, New Orleans, LA 70131", ...major },
  { "Event Name": "2027 Santa Maria Shootout", Date: "7/25/27", Course: "Santa Maria", Address: "18460 Santa Maria Pkwy, Baton Rouge, LA 70810", ...regular },
  { "Event Name": "2027 NOLA City Park Classic", Date: "8/29/27", Course: "Bayou Oaks South", Address: "1040 Filmore Ave, New Orleans, LA 70124", ...regular },
  { "Event Name": "2027 Fall Championship", Date: "9/26/27", Course: "Tamahka Trails", Address: "222 Slim Lemoine Rd, Marksville, LA 71351", ...major },
  { "Event Name": "2027 Oak Knoll Open", Date: "10/31/27", Course: "Oak Knoll", Address: "45246 Country Club Rd, Hammond, LA 70401", ...regular },
  { "Event Name": "2027 Beaver Creek Challenge", Date: "11/28/27", Course: "Beaver Creek", Address: "1100 Plains-Port Hudson Rd, Zachary, LA 70791", ...regular },
  { "Event Name": "2027 Horses Championship", Date: "12/26/27", Course: "The Island", Address: "23550 Myrtle Grove Rd, Plaquemine, LA 70764", ...championship },
].map((e) => ({ ...e, Status: "Planned", "Tee Time": "TBD" }))

// Hole-by-hole pars for the courses new in 2027, from published scorecards
// (GolfLink, GolfPass, Hole19, TheGrint). Added along with the events, and
// only for a course that has no pars yet.
export const SEASON_PARS = {
  "False River": [4, 4, 3, 5, 3, 5, 4, 4, 4, 5, 4, 3, 5, 3, 4, 4, 4, 4],
  "Carter Plantation": [4, 4, 3, 5, 4, 5, 4, 3, 4, 4, 4, 3, 5, 3, 4, 5, 4, 4],
  "Webb Memorial": [4, 4, 3, 5, 3, 4, 5, 4, 4, 4, 5, 4, 5, 4, 3, 4, 3, 4],
  "English Turn": [4, 5, 3, 4, 4, 5, 4, 3, 4, 4, 5, 3, 4, 4, 5, 4, 3, 4],
  "Bayou Oaks South": [4, 3, 5, 4, 4, 4, 3, 4, 5, 4, 5, 4, 4, 3, 4, 4, 3, 5],
  "Tamahka Trails": [5, 3, 4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 3, 5, 3, 4, 4, 4],
}

// Trophy cost by event type. The button in Admin > Events offers to fill
// these in on any 2027 event whose Trophy Cost doesn't match yet.
export const SEASON_TROPHY_COST = { Regular: "$50", Major: "$70", Championship: "$70" }
