import { httpClient } from "./http.service.js";

const OPEN_ALEX_URL = "https://api.openalex.org/works";
const OPEN_ALEX_CANDIDATE_LIMIT = 180;

const decodeAbstract = (abstractInvertedIndex) => {
  if (!abstractInvertedIndex) {
    return "";
  }

  return Object.entries(abstractInvertedIndex)
    .flatMap(([word, positions]) =>
      positions.map((position) => ({ word, position })),
    )
    .sort((left, right) => left.position - right.position)
    .map((entry) => entry.word)
    .join(" ")
    .trim();
};

export const fetchOpenAlexPublications = async (expandedQuery) => {
  const queries = Array.isArray(expandedQuery)
    ? expandedQuery.filter(Boolean)
    : [expandedQuery].filter(Boolean);

  if (!queries.length) {
    return [];
  }

  const responses = await Promise.allSettled(
    queries.slice(0, 4).flatMap((query) => [
      httpClient.get(OPEN_ALEX_URL, {
        params: {
          search: query,
          "per-page": 50,
          page: 1,
          sort: "relevance_score:desc",
        },
        timeout: 10000,
      }),
      httpClient.get(OPEN_ALEX_URL, {
        params: {
          search: query,
          "per-page": 30,
          page: 1,
          sort: "publication_date:desc",
        },
        timeout: 10000,
      }),
    ]),
  );

  const works = responses
    .flatMap((response) =>
      response.status === "fulfilled" ? response.value.data?.results || [] : [],
    )
    .slice(0, OPEN_ALEX_CANDIDATE_LIMIT);

  return works.map((work, index) => {
    const abstract = decodeAbstract(work.abstract_inverted_index);
    const snippet =
      abstract?.split(". ").slice(0, 2).join(". ").trim() ||
      "No abstract snippet available.";

    return {
      id: work.id || `openalex-${index}`,
      title: work.display_name || "Untitled publication",
      authors: (work.authorships || [])
        .map((authorship) => authorship?.author?.display_name)
        .filter(Boolean),
      year: work.publication_year || null,
      source: "OpenAlex",
      url:
        work.primary_location?.landing_page_url ||
        work.primary_location?.pdf_url ||
        work.doi ||
        work.id ||
        "",
      journal:
        work.primary_location?.source?.display_name || "Unknown journal",
      abstract,
      snippet,
      citedByCount: work.cited_by_count || 0,
    };
  });
};
