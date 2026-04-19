import { startTransition, useEffect, useRef } from "react";
import { useStore } from "../store/useStore";
import { useNavigate } from "react-router-dom";

const SearchForm = () => {
  const navigate = useNavigate();
  const diseaseInputRef = useRef(null);
  const form = useStore((state) => state.form);
  const loading = useStore((state) => state.loading);
  const error = useStore((state) => state.error);
  const setFormField = useStore((state) => state.setFormField);
  const searchResearch = useStore((state) => state.searchResearch);
  const triggerResultsHighlight = useStore(
    (state) => state.triggerResultsHighlight,
  );
  const hasStructured = form.disease.trim() && form.specificQuery.trim();
  const hasNatural = form.userMessage.trim();
  const isDisabled = (!hasStructured && !hasNatural) || loading;

  const handleChange = ({ target }) => {
    setFormField(target.name, target.value);
  };

  const handleSearch = async () => {
    const success = await searchResearch();

    if (success) {
      startTransition(() => {
        navigate("/");
      });
      window.scrollTo({ top: 0, behavior: "auto" });
      requestAnimationFrame(() => {
        triggerResultsHighlight();
      });
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter") {
      handleSearch();
    }
  };

  useEffect(() => {
    diseaseInputRef.current?.focus();
  }, []);

  return (
    <div className="search-panel">
      <div className="search-panel-header">
        <div>
          <p className="search-kicker">Clinical Intake</p>
          <h2>Build A Research Query</h2>
        </div>
      </div>
      <p className="info">
        Results are expanded with disease context, then ranked by relevance,
        recency, and source credibility across publications and clinical trials.
      </p>
      <div className="form-grid">
        <label className="field">
          <span>Disease</span>
          <input
            ref={diseaseInputRef}
            name="disease"
            value={form.disease}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Cancer, diabetes, glioblastoma..."
            className="search-input"
          />
        </label>
        <label className="field">
          <span>Patient Name (optional)</span>
          <input
            name="patientName"
            value={form.patientName}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="John Smith"
            className="search-input"
          />
        </label>
        <label className="field field-wide">
          <span>Intent (optional)</span>
          <input
            name="intent"
            value={form.intent}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Evaluate latest evidence and treatment options"
            className="search-input"
          />
        </label>
        <label className="field field-wide">
          <span>Specific Query</span>
          <input
            name="specificQuery"
            value={form.specificQuery}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Immunotherapy response, treatment outcomes..."
            className="search-input"
          />
        </label>
        <label className="field">
          <span>Location (optional)</span>
          <input
            name="location"
            value={form.location}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="India, New York, London..."
            className="search-input"
          />
        </label>
        <label className="field field-wide">
          <span>Natural-Language Follow-up (optional)</span>
          <input
            name="userMessage"
            value={form.userMessage}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Can I take Vitamin D with lung cancer?"
            className="search-input"
          />
        </label>
      </div>
      <div className="search-actions">
        <button
          onClick={handleSearch}
          className="search-button"
          disabled={isDisabled}
          type="button"
        >
          {loading ? "Searching..." : "Search Research"}
        </button>
        {error ? <p className="error-text">{error}</p> : null}
      </div>
    </div>
  );
};

export default SearchForm;
