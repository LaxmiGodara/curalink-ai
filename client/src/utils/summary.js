export const SUMMARY_SECTION_LABELS = [
  "Condition Overview",
  "Research Insights",
  "Clinical Trials Summary",
  "Source Attribution",
];

export const parseAiSummarySections = (aiSummary = "") => {
  const normalized = typeof aiSummary === "string" ? aiSummary.trim() : "";

  if (!normalized) {
    return SUMMARY_SECTION_LABELS.map((title) => ({
      title,
      content: "",
    }));
  }

  const chunks = normalized
    .split(/\s*(?=\d\.\s)/)
    .map((chunk) => chunk.replace(/^\d\.\s*/, "").trim())
    .filter(Boolean);

  return SUMMARY_SECTION_LABELS.map((title, index) => ({
    title,
    content: chunks[index] || "",
  }));
};
