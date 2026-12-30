import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { getNews } from "../data/googleSheets"
import { getEventRecaps } from "../utils/eventRecaps"

// "Yes" (or Y / True / X / 1) in the News tab's Featured column.
function isFeatured(article) {
  return /^(yes|y|true|x|1)$/i.test((article.Featured || "").trim())
}

function NewsCard({ article }) {
  const text = article.Article || ""
  return (
    <Link className="news-card" to={`/news/${article["Article ID"]}`}>
      <div className="news-card-image-wrap">
        <img src={article.Image} alt={article.Headline} />
        <span className="news-card-date">{article.Date}</span>
        {article.recap && <span className="news-card-tag">Event recap</span>}
      </div>
      <div className="news-card-body">
        <h3>{article.Headline}</h3>
        <p>{text.length > 220 ? text.substring(0, 220) + "..." : text}</p>
        <span className="news-card-read-more">Read More →</span>
      </div>
    </Link>
  )
}

// When a story was posted. News rows give "M/D" (sometimes with a year);
// without a year it's the most recent such date that isn't in the future.
// Recaps are dated by their event.
function postedDate(article) {
  if (article.sortDate) return article.sortDate
  const parts = String(article.Date || "").split("/").map((p) => Number(p.trim()))
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return new Date(0)
  const today = new Date()
  if (parts.length === 3) return new Date(parts[2] < 100 ? 2000 + parts[2] : parts[2], parts[0] - 1, parts[1])
  const date = new Date(today.getFullYear(), parts[0] - 1, parts[1])
  if (date > today) date.setFullYear(date.getFullYear() - 1)
  return date
}

// Newest first; on the same day, recaps first, then the higher Article ID.
function byPosted(a, b) {
  return postedDate(b) - postedDate(a)
    || Number(Boolean(b.recap)) - Number(Boolean(a.recap))
    || Number(b["Article ID"]) - Number(a["Article ID"])
}

// featuredOnly: the home page shows the latest event recap and the
// articles marked Featured. The News page shows every recap and article.
function News({ featuredOnly = false }) {
  const [articles, setArticles] = useState([])
  const [recaps, setRecaps] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadNews() {
      try {
        const data = await getNews()

        const sorted = data.sort(
          (a, b) => Number(b["Article ID"]) - Number(a["Article ID"])
        )

        setArticles(featuredOnly ? sorted.filter(isFeatured) : sorted)
      } catch (error) {
        console.error(error)
      } finally {
        setLoading(false)
      }
    }

    loadNews()
    getEventRecaps()
      .then((list) => setRecaps(featuredOnly ? list.slice(0, 1) : list))
      .catch((error) => console.error(error))
  }, [featuredOnly])

  if (loading) {
    return (
      <section className="card">
        <h2>Latest News</h2>
        <p>Loading...</p>
      </section>
    )
  }

  // Recaps and articles together, in the order they were posted. The
  // home page shows the newest recap with the Featured articles.
  const list = [...recaps, ...articles].sort(byPosted)

  return (
    <section className="card">
      <h2>Latest News</h2>
      {list.length === 0 && <p>{featuredOnly ? "No featured stories right now." : "No stories right now."}</p>}
      <div className="news-grid">
        {list.map((article) => <NewsCard key={article["Article ID"]} article={article} />)}
      </div>
    </section>
  )
}

export default News
