import { parseStringPromise } from "xml2js";
import { httpClient } from "./http.service.js";

const PUBMED_SEARCH_URL =
  "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi";
const PUBMED_FETCH_URL =
  "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi";
const PUBMED_CANDIDATE_LIMIT = 180;

const extractText = (value) => {
  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value.map((item) => extractText(item)).join(" ").trim();
  }

  if (typeof value === "object") {
    return Object.entries(value)
      .filter(([key]) => key !== "$")
      .map(([, nestedValue]) => extractText(nestedValue))
      .filter(Boolean)
      .join(" ")
      .trim();
  }

  return "";
};

const extractAuthors = (authorList = []) =>
  authorList
    .map((author) => {
      const person = author?.Author?.[0] || author;
      const collectiveName = extractText(person?.CollectiveName);

      if (collectiveName) {
        return collectiveName;
      }

      const foreName = extractText(person?.ForeName);
      const lastName = extractText(person?.LastName);

      return [foreName, lastName].filter(Boolean).join(" ").trim();
    })
    .filter(Boolean);

const extractYear = (article) => {
  const directYear =
    extractText(article?.Journal?.[0]?.JournalIssue?.[0]?.PubDate?.[0]?.Year) ||
    extractText(article?.ArticleDate?.[0]?.Year);

  if (directYear) {
    return Number.parseInt(directYear, 10);
  }

  const medlineDate = extractText(
    article?.Journal?.[0]?.JournalIssue?.[0]?.PubDate?.[0]?.MedlineDate,
  );
  const yearMatch = medlineDate.match(/\b(19|20)\d{2}\b/);

  return yearMatch ? Number.parseInt(yearMatch[0], 10) : null;
};

export const fetchPubMedPublications = async (expandedQuery) => {
  const queries = Array.isArray(expandedQuery)
    ? expandedQuery.filter(Boolean)
    : [expandedQuery].filter(Boolean);

  if (!queries.length) {
    return [];
  }

  const searchResponses = await Promise.allSettled(
    queries.slice(0, 4).map((query) =>
      httpClient.get(PUBMED_SEARCH_URL, {
        params: {
          db: "pubmed",
          term: query,
          retmax: 60,
          retmode: "json",
          sort: "pub date",
        },
        timeout: 10000,
      }),
    ),
  );

  const ids = [
    ...new Set(
      searchResponses.flatMap((response) =>
        response.status === "fulfilled"
          ? response.value.data?.esearchresult?.idlist || []
          : [],
      ),
    ),
  ].slice(0, PUBMED_CANDIDATE_LIMIT);

  if (!ids.length) {
    return [];
  }

  const fetchResponse = await httpClient.get(PUBMED_FETCH_URL, {
    params: {
      db: "pubmed",
      id: ids.join(","),
      retmode: "xml",
    },
    timeout: 10000,
  });

  const parsed = await parseStringPromise(fetchResponse.data);
  const articles = parsed?.PubmedArticleSet?.PubmedArticle || [];

  return articles.map((entry, index) => {
    const article = entry?.MedlineCitation?.[0]?.Article?.[0];
    const pmid = extractText(entry?.MedlineCitation?.[0]?.PMID);
    const abstract = extractText(article?.Abstract?.[0]?.AbstractText);
    const snippet =
      abstract?.split(". ").slice(0, 2).join(". ").trim() ||
      "No abstract snippet available.";

    return {
      id: pmid || `pubmed-${index}`,
      title: extractText(article?.ArticleTitle) || "Untitled publication",
      authors: extractAuthors(article?.AuthorList?.[0]?.Author || []),
      year: extractYear(article),
      source: "PubMed",
      url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : "",
      journal: extractText(article?.Journal?.[0]?.Title) || "Unknown journal",
      abstract,
      snippet,
    };
  });
};
