import { useStore } from "../store/useStore";
import SkeletonCards from "../components/SkeletonCards";
import { parseAiSummarySections } from "../utils/summary";

const Reasoning = () => {
  const aiSummary = useStore((state) => state.aiSummary);
  const loading = useStore((state) => state.loading);
  const hasSearched = useStore((state) => state.hasSearched);
  const sections = parseAiSummarySections(aiSummary);

  return (
    <article className="panel">
      <div className="panel-header">
        <div>
          <p className="panel-kicker">AI Reasoning</p>
          <h2>Structured Summary</h2>
        </div>
      </div>
      {loading ? (
        <SkeletonCards count={4} />
      ) : aiSummary ? (
        <div className="summary-grid">
          {sections.map((section) => (
            <article className="summary-card" key={section.title}>
              <h3>{section.title}</h3>
              <p>{section.content || "No section content available."}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="panel-empty">
          {hasSearched
            ? "No AI reasoning available."
            : "Run a search from the dashboard to load AI reasoning."}
        </p>
      )}
    </article>
  );
};

export default Reasoning;
