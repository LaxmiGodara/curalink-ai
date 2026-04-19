import { create } from "zustand";
import { parseAiSummarySections } from "../utils/summary";
import axiosClient from "../api/axiosClient";

let resultsHighlightTimer = null;
let activeSearchController = null;
let activeSearchRequestId = 0;

const emptyResults = {
  publications: [],
  trials: [],
  confidence: { score: 0, label: "LOW" },
  candidatePool: { total: 0, filtered: 0 },
  reasoning: [],
  evidence: [],
  conversation: [],
};

export const useStore = create((set, get) => ({
  results: emptyResults,
  form: {
    patientName: "",
    disease: "",
    intent: "",
    specificQuery: "",
    location: "",
    userMessage: "",
  },
  conversationId: "",
  publications: [],
  trials: [],
  references: [],
  aiSummary: "",
  confidence: null,
  retrievalStats: null,
  chat: [],
  loading: false,
  error: "",
  hasSearched: false,
  resultsHighlighted: false,
  activeMenuPath: "/publications",
  setFormField: (name, value) =>
    set((state) => ({
      form: { ...state.form, [name]: value },
      error: state.error ? "" : state.error,
    })),
  setActiveMenuPath: (path) => set({ activeMenuPath: path }),
  clearError: () => set({ error: "" }),
  triggerResultsHighlight: () => {
    if (resultsHighlightTimer) {
      clearTimeout(resultsHighlightTimer);
    }

    set({ resultsHighlighted: true });
    resultsHighlightTimer = setTimeout(() => {
      set({ resultsHighlighted: false });
      resultsHighlightTimer = null;
    }, 5000);
  },
  searchResearch: async () => {
    const { form, conversationId } = get();
    const hasStructured = form.disease.trim() && form.specificQuery.trim();
    const hasNatural = form.userMessage.trim();
    let controller = null;
    let requestId = 0;

    if (!hasStructured && !hasNatural) {
      set({ error: "Provide structured fields or a natural-language message." });
      return false;
    }

    try {
      if (activeSearchController) {
        activeSearchController.abort();
      }

      controller = new AbortController();
      requestId = activeSearchRequestId + 1;
      activeSearchController = controller;
      activeSearchRequestId = requestId;

      set({ loading: true, error: "" });
      const response = await axiosClient.post("/api/search", {
        ...form,
        conversationId,
      }, {
        signal: controller.signal,
      });

      if (requestId !== activeSearchRequestId) {
        return false;
      }

      const payload = response.data || {};

      const publications = payload.publications || [];
      const trials = payload.trials || [];
      const confidence = payload.confidence || { score: 0, label: "LOW" };
      const retrievalStats = payload.retrievalStats || null;
      const totalCandidates = retrievalStats
        ? retrievalStats.totalPublicationCandidates + retrievalStats.trialCandidates
        : publications.length + trials.length;
      const filteredCandidates = publications.length + trials.length;
      const candidatePool = {
        total: payload.candidatePool?.total ?? totalCandidates,
        filtered: payload.candidatePool?.filtered ?? filteredCandidates,
      };
      const evidence = payload.evidence || payload.references || [];
      const conversation = payload.conversation || [];
      const reasoning =
        payload.reasoning ||
        parseAiSummarySections(payload.aiSummary).filter(
          (section) => section.content,
        );
      const userPrompt =
        form.userMessage ||
        `${payload.input?.disease || form.disease}: ${
          payload.input?.specificQuery || form.specificQuery
        }${payload.input?.location || form.location ? ` (${payload.input?.location || form.location})` : ""}`;

      set((state) => ({
        results: {
          publications,
          trials,
          confidence,
          candidatePool,
          reasoning,
          evidence,
          conversation,
        },
        publications,
        trials,
        references: payload.references || [],
        aiSummary: payload.aiSummary || "",
        confidence,
        retrievalStats,
        conversationId: payload.conversationId || state.conversationId,
        hasSearched: true,
        chat: [
          ...state.chat,
          {
            role: "user",
            content: userPrompt,
          },
          {
            role: "assistant",
            content: payload.aiSummary || "No summary returned.",
          },
        ],
      }));

      return true;
    } catch (error) {
      if (error?.code === "ERR_CANCELED" || error?.name === "CanceledError") {
        return false;
      }

      console.error(error);
      const isServerUnavailable =
        error?.code === "ERR_NETWORK" ||
        error?.message?.toLowerCase().includes("network error");
      const backendMessage = error?.response?.data?.error;

      set({
        error:
          backendMessage ||
          (isServerUnavailable
            ? "Backend server is not reachable. Start the server and try again."
            : "Something went wrong. Please try again."),
        results: emptyResults,
        publications: [],
        trials: [],
        references: [],
        aiSummary: "",
        confidence: null,
        retrievalStats: null,
      });
      return false;
    } finally {
      if (requestId === activeSearchRequestId) {
        if (activeSearchController === controller) {
          activeSearchController = null;
        }
        set({ loading: false });
      }
    }
  },
}));
