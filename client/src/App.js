import { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import "./App.css";
import Dashboard from "./pages/Dashboard";
import Publications from "./pages/Publications";
import Trials from "./pages/Trials";
import Reasoning from "./pages/Reasoning";
import Evidence from "./pages/Evidence";
import Conversation from "./pages/Conversation";
import MenuBar from "./components/MenuBar";
import StatsGrid from "./components/StatsGrid";
import { useStore } from "./store/useStore";

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const hasMounted = useRef(false);
  const contentRef = useRef(null);
  const rightSectionRef = useRef(null);
  const menuRef = useRef(null);
  const pendingMenuReturnRef = useRef(false);
  const hasSearched = useStore((state) => state.hasSearched);
  const results = useStore((state) => state.results);
  const resultsHighlighted = useStore((state) => state.resultsHighlighted);
  const setActiveMenuPath = useStore((state) => state.setActiveMenuPath);
  const showEmbeddedConversation = location.pathname === "/";
  const [isMenuVisible, setIsMenuVisible] = useState(false);

  const showBackToMenu = location.pathname !== "/" && !isMenuVisible;

  useEffect(() => {
    if (location.pathname !== "/") {
      setActiveMenuPath(location.pathname);
    }
  }, [location.pathname, setActiveMenuPath]);

  useEffect(() => {
    const menuElement = menuRef.current;
    let previousVisibility = null;

    if (!menuElement || typeof IntersectionObserver === "undefined") {
      setIsMenuVisible(false);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.35;

        if (previousVisibility === isVisible) {
          return;
        }

        previousVisibility = isVisible;
        setIsMenuVisible(isVisible);
      },
      {
        threshold: [0.35],
      },
    );

    observer.observe(menuElement);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;

      if (location.pathname !== "/") {
        navigate("/", { replace: true });
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
      }
    }

    if (location.pathname === "/") {
      if (pendingMenuReturnRef.current) {
        pendingMenuReturnRef.current = false;
        rightSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
          inline: "nearest",
        });
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }

    contentRef.current?.scrollIntoView({
      behavior: "auto",
      block: "start",
    });
  }, [location.pathname, navigate]);

  const handleBackToMenu = () => {
    pendingMenuReturnRef.current = true;
    navigate("/", { replace: false });
  };

  return (
    <div className="app-shell">
      <div className="app-bg app-bg-one" />
      <div className="app-bg app-bg-two" />

      <main className="app-layout">
        <div className="dashboard-layout">
          <div className="left-section">
            <Dashboard />
            {showEmbeddedConversation ? <Conversation embedded /> : null}
          </div>
          <div ref={rightSectionRef} className="right-section">
            <div
              className={`stats-card ${
                resultsHighlighted ? "results-highlight" : ""
              }`}
            >
              <StatsGrid
                publications={results.publications}
                trials={results.trials}
                confidence={results.confidence}
                candidatePool={results.candidatePool}
              />
            </div>
            <div ref={menuRef} className="menu-card">
              <MenuBar disabled={!hasSearched} />
            </div>
          </div>
        </div>
        <section ref={contentRef} className="content-section">
          <Routes>
            <Route path="/" element={<div className="route-placeholder" />} />
            <Route path="/publications" element={<Publications />} />
            <Route path="/trials" element={<Trials />} />
            <Route path="/reasoning" element={<Reasoning />} />
            <Route path="/evidence" element={<Evidence />} />
            <Route path="/conversation" element={<Conversation />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </section>
        {showBackToMenu ? (
          <button
            type="button"
            className="back-to-menu-link"
            onClick={handleBackToMenu}
          >
            Back to Menu ^
          </button>
        ) : null}
      </main>
    </div>
  );
}

export default App;

