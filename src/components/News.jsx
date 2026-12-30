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

  if (featuredOnly) {
    const list = [...recaps, ...articles]
    return (
      <section className="card">
        <h2>Latest News</h2>
        {list.length === 0 && <p>No featured stories right now.</p>}
        <div className="news-grid">
          {list.map((article) => <NewsCard key={article["Article ID"]} article={article} />)}
        </div>
      </section>
    )
  }

  return (
    <>
      {recaps.length > 0 && (
        <section className="card">
          <h2>Event Recaps</h2>
          <p className="news-section-note">Written automatically from the scorecards once every team in an event is in.</p>
          <div className="news-grid">
            {recaps.map((article) => <NewsCard key={article["Article ID"]} article={article} />)}
          </div>
        </section>
      )}

      <section className="card">
        <h2>Latest News</h2>
        {articles.length === 0 && <p>No stories right now.</p>}
        <div className="news-grid">
          {articles.map((article) => <NewsCard key={article["Article ID"]} article={article} />)}
        </div>
      </section>
    </>
  )
}

export default News
