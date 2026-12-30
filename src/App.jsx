import "./App.css"
import "./theme.css"
import "./profile.css"
import "./cards.css"
import "./compare.css"
import "./gallery.css"
import "./rules.css"
import "./leaderboard.css"
import "./schedule.css"
import "./live.css"
import "./matchmaking.css"
import "./sponsor.css"
import "./admin.css"
import "./alerts.css"
import "./mobile.css"
import "./transitions.css"
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigationType } from "react-router-dom"

import Header from "./components/Header"
import Hero from "./components/Hero"
import Footer from "./components/Footer"
import AdvertisementBanner from "./components/AdvertisementBanner"
import AnnouncementBanner from "./components/AnnouncementBanner"
import AlertsPrompt from "./components/AlertsPrompt"
import { PAGE_HEROES } from "./siteConfig"

import Home from "./pages/Home"
import LeaderboardPage from "./pages/LeaderboardPage"
import SchedulePage from "./pages/SchedulePage"
import PlayersPage from "./pages/PlayersPage"
import StatsPage from "./pages/StatsPage"
import GalleryPage from "./pages/GalleryPage"
import NewsPage from "./pages/NewsPage"
import PastMatchesPage from "./pages/PastMatchesPage"
import RulesPage from "./pages/RulesPage"
import PlayerProfile from "./pages/PlayerProfile"
import ArticlePage from "./pages/ArticlePage"
import PointsCalculatorPage from "./pages/PointsCalculatorPage"
import ComparePlayersPage from "./pages/ComparePlayersPage"
import HallOfChampionsPage from "./pages/HallOfChampionsPage"
import CourseHistoryPage from "./pages/CourseHistoryPage"
import NextEventPage from "./pages/NextEventPage"
import LiveScoringPage from "./pages/LiveScoringPage"
import LiveScorecardPage from "./pages/LiveScorecardPage"
import AdminPage from "./pages/AdminPage"
import WrappedPage from "./pages/WrappedPage"

function getPageHero(pathname) {
  if (PAGE_HEROES[pathname]) return PAGE_HEROES[pathname]
  if (pathname.startsWith("/news/")) return PAGE_HEROES["/news"]
  // Player profiles and the Next Event page already open with their own
  // photo banner.
  return null
}

function Layout() {
  const location = useLocation()
  const isHome = location.pathname === "/"
  const pageHero = getPageHero(location.pathname)
  // Going back fades in from the left, going forward slides in from the right.
  const direction = useNavigationType() === "POP" ? "back" : "forward"

  return (
    <div className={`website${isHome ? " is-home" : ""}`}>
      <Header />

      <AnnouncementBanner />

      <AlertsPrompt />

      {/* Keyed by page so each new page plays its entrance animation. */}
      <div key={location.pathname} className={`page-transition page-transition-${direction}`}>
      {!isHome && pageHero && <Hero {...pageHero} />}

      <main className={isHome ? "main main-home" : pageHero ? "main" : "main main-no-hero"}>
        <Routes>
          <Route path="/" element={<Home />} />

          <Route path="/leaderboard" element={<LeaderboardPage />} />

          <Route path="/schedule" element={<SchedulePage />} />

          <Route path="/players" element={<PlayersPage />} />

          <Route path="/stats" element={<StatsPage />} />

          <Route path="/gallery" element={<GalleryPage />} />

          <Route path="/news" element={<NewsPage />} />

          <Route path="/news/:id" element={<ArticlePage />} />

          <Route path="/past-matches" element={<PastMatchesPage />} />

          <Route path="/rules" element={<RulesPage />} />

          <Route path="/calculator" element={<PointsCalculatorPage />} />

          <Route path="/compare-players" element={<ComparePlayersPage />} />

          <Route path="/hall-of-champions" element={<HallOfChampionsPage />} />

          <Route path="/course-history" element={<CourseHistoryPage />} />

          <Route path="/next-event" element={<NextEventPage />} />

          <Route path="/live" element={<LiveScoringPage />} />

          <Route path="/live/:eventId/:team" element={<LiveScorecardPage />} />

          <Route path="/admin" element={<AdminPage />} />

          <Route path="/wrapped" element={<WrappedPage />} />

          <Route path="/wrapped/:season" element={<WrappedPage />} />

          <Route path="/auto-matchmaking" element={<Navigate to="/admin" replace />} />

          <Route path="/sponsor-stats" element={<Navigate to="/admin" replace />} />

          <Route
            path="/player-profile/:name"
            element={<PlayerProfile />}
          />
        </Routes>
      </main>
      </div>

      <Footer />

      <AdvertisementBanner />
    </div>
  )
}

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Layout />
    </BrowserRouter>
  )
}

export default App
