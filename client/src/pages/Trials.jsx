import { useStore } from "../store/useStore";
import SkeletonCards from "../components/SkeletonCards";

const formatStatus = (status) =>
  status
    ?.toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ") || "Unknown";

const Trials = () => {
  const trials = useStore((state) => state.results.trials);
  const loading = useStore((state) => state.loading);
  const hasSearched = useStore((state) => state.hasSearched);

  return (
    <article className="panel">
      <div className="panel-header">
        <div>
          <p className="panel-kicker">Studies</p>
          <h2>Clinical Trials</h2>
        </div>
      </div>
      {loading ? (
        <SkeletonCards count={5} />
      ) : trials.length === 0 ? (
        <p className="panel-empty">
          {hasSearched
            ? "No trials found for this query."
            : "Run a search from the dashboard to load trials."}
        </p>
      ) : (
        <div className="card-list">
          {trials.map((item) => (
            <article className="result-card" key={item.id}>
              <div className="result-meta">
                <span className="pill status-pill">{formatStatus(item.status)}</span>
              </div>
              <h3>{item.title}</h3>
              <p className="muted-text">
                <strong>Location:</strong> {item.location}
              </p>
              <p className="muted-text">
                <strong>Eligibility:</strong> {item.eligibility || "Not provided"}
              </p>
              <p className="muted-text">
                <strong>Contact:</strong>{" "}
                {[item.contact?.name, item.contact?.email, item.contact?.phone]
                  .filter(Boolean)
                  .join(", ") || "Not provided"}
              </p>
              {item.url ? (
                <a
                  className="result-link"
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  View Trial ->
                </a>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </article>
  );
};

export default Trials;
