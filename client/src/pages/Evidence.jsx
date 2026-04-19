import { useStore } from "../store/useStore";
import SkeletonCards from "../components/SkeletonCards";

const Evidence = () => {
  const references = useStore((state) => state.references);
  const loading = useStore((state) => state.loading);
  const hasSearched = useStore((state) => state.hasSearched);

  return (
    <article className="panel">
      <div className="panel-header">
        <div>
          <p className="panel-kicker">Attribution</p>
          <h2>Evidence</h2>
        </div>
      </div>
      {loading ? (
        <SkeletonCards count={5} />
      ) : references.length === 0 ? (
        <p className="panel-empty">
          {hasSearched
            ? "No source-backed evidence available."
            : "Run a search from the dashboard to load evidence."}
        </p>
      ) : (
        <div className="card-list">
          {references.map((ref, index) => (
            <article className="result-card" key={`${ref.title}-${index}`}>
              <div className="result-meta">
                <span className="pill source-pill">{ref.platform}</span>
                <span className="pill">{ref.year || "Year N/A"}</span>
              </div>
              <h3>{ref.title}</h3>
              <p className="muted-text">
                <strong>Supporting snippet:</strong> {ref.snippet || "N/A"}
              </p>
              {ref.url ? (
                <a
                  className="result-link"
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Source ->
                </a>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </article>
  );
};

export default Evidence;
