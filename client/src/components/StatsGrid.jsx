const normalizeConfidenceLabel = (label) =>
  typeof label === "string" ? label.toUpperCase() : "LOW";

const StatsGrid = ({ publications, trials, confidence, candidatePool }) => {
  const label = normalizeConfidenceLabel(confidence?.label);
  const candidatePoolText = candidatePool
    ? `${candidatePool.total} -> ${candidatePool.filtered}`
    : "0 -> 0";

  return (
    <section className="stats-grid" aria-label="Search summary">
      <article className="stat-box">
        <span className="stat-label">Publications</span>
        <strong>{publications.length}</strong>
      </article>
      <article className="stat-box">
        <span className="stat-label">Clinical Trials</span>
        <strong>{trials.length}</strong>
      </article>
      <article className="stat-box">
        <span className="stat-label">Confidence</span>
        <div className={`confidence ${label.toLowerCase()}`}>{label}</div>
      </article>
      <article className="stat-box">
        <span className="stat-label">Candidate Pool</span>
        <strong>{candidatePoolText}</strong>
      </article>
    </section>
  );
};

export default StatsGrid;
