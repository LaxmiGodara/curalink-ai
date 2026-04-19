import SearchForm from "../components/SearchForm";

const Dashboard = () => {
  return (
    <section className="hero-card">
      <div className="hero-copy">
        <p className="eyebrow">AI medical research assistant</p>
        <h1>CuraLink AI</h1>
        <p className="hero-text">
          A clinical research companion designed to feel like a modern hospital
          intelligence desk. Search by disease, review publications and trials,
          and carry medical follow-ups in one focused workflow.
        </p>
        <div className="hero-badges" aria-label="Platform highlights">
          <span className="hero-badge">PubMed + OpenAlex</span>
          <span className="hero-badge">Clinical Trials</span>
          <span className="hero-badge">Follow-up Aware</span>
          <span className="hero-badge">Evidence-first workflow</span>
        </div>
      </div>

      <SearchForm />
    </section>
  );
};

export default Dashboard;
