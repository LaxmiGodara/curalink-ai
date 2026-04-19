import { useStore } from "../store/useStore";
import SkeletonCards from "../components/SkeletonCards";

const Publications = () => {
  const publications = useStore((state) => state.results.publications);
  const loading = useStore((state) => state.loading);
  const hasSearched = useStore((state) => state.hasSearched);

  return (
    <article className="panel">
      <div className="panel-header">
        <div>
          <p className="panel-kicker">Evidence</p>
          <h2>Publications</h2>
        </div>
      </div>
      {loading ? (
        <SkeletonCards count={5} />
      ) : publications.length === 0 ? (
        <p className="panel-empty">
          {hasSearched
            ? "No publications found for this query."
            : "Run a search from the dashboard to load publications."}
        </p>
      ) : (
        <div className="card-list">
          {publications.map((item) => (
            <article className="result-card" key={item.id}>
              <div className="result-meta">
                <span className="pill">{item.year || "Year N/A"}</span>
                <span className="pill source-pill">{item.source}</span>
              </div>
              <h3>{item.title}</h3>
              <p className="muted-text">
                <strong>Authors:</strong> {item.authors?.join(", ") || "Unknown"}
              </p>
              <p className="muted-text">
                <strong>Year:</strong> {item.year || "Unknown"}
              </p>
              <p className="muted-text">
                <strong>Summary:</strong> {item.snippet || "No summary available."}
              </p>
              {item.url ? (
                <a
                  className="result-link"
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  View Source ->
                </a>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </article>
  );
};

export default Publications;
