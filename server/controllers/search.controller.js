import { fetchPubMedPublications } from "../services/pubmed.service.js";
import { fetchOpenAlexPublications } from "../services/openalex.service.js";
import { fetchClinicalTrials } from "../services/trials.service.js";
import {
  extractMedicalContext,
  generateResearchSummary,
} from "../services/ai.service.js";
import {
  getRecentConversationContext,
  saveConversation,
} from "../services/conversation.service.js";

const MAX_INPUT_LENGTH = 400;
const normalizeInput = (value) =>
  value?.trim().slice(0, MAX_INPUT_LENGTH) || "";
const retrievalCache = new Map();
const retrievalInFlight = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_PUBLICATIONS = 8;
const MAX_TRIALS = 8;
const MAX_CACHE_ENTRIES = 100;
const SOURCE_NAMES = ["PubMed", "OpenAlex", "ClinicalTrials.gov"];

const generateConversationId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

const extractStructuredInput = (body) => ({
  patientName: normalizeInput(body.patientName),
  disease: normalizeInput(body.disease),
  intent: normalizeInput(body.intent),
  specificQuery: normalizeInput(body.specificQuery || body.query),
  location: normalizeInput(body.location),
  userMessage: normalizeInput(body.userMessage),
  conversationId: normalizeInput(body.conversationId),
});

const buildEffectiveQuery = ({
  specificQuery,
  userMessage,
  previousSpecificQuery,
}) => {
  if (specificQuery && userMessage) {
    return `${specificQuery}. Follow-up: ${userMessage}`.trim();
  }

  return specificQuery || userMessage || previousSpecificQuery || "";
};

const buildExpandedQuery = ({
  disease,
  specificQuery,
  intent,
  previousSpecificQuery,
}) =>
  [specificQuery, disease, intent, previousSpecificQuery]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

const buildSearchQueries = ({
  disease,
  specificQuery,
  intent,
  userMessage,
  location,
  previousSpecificQuery,
}) => {
  const primaryQuery = buildExpandedQuery({
    disease,
    specificQuery,
    intent,
    previousSpecificQuery,
  });

  const rawQueries = [
    primaryQuery,
    [specificQuery, disease].filter(Boolean).join(" "),
    [previousSpecificQuery, disease].filter(Boolean).join(" "),
    [specificQuery, previousSpecificQuery, disease].filter(Boolean).join(" "),
    [userMessage, disease].filter(Boolean).join(" "),
    [specificQuery, disease, "clinical trial"].filter(Boolean).join(" "),
    [specificQuery, disease, "systematic review"].filter(Boolean).join(" "),
    [specificQuery, disease, location].filter(Boolean).join(" "),
    [disease, intent, "latest evidence"].filter(Boolean).join(" "),
  ];

  return [
    ...new Set(
      rawQueries
        .map((query) => query.replace(/\s+/g, " ").trim())
        .filter(Boolean),
    ),
  ];
};

const buildRetrievalCacheKey = ({
  disease,
  specificQuery,
  location,
  intent,
  previousSpecificQuery,
}) =>
  [disease, specificQuery, location, intent, previousSpecificQuery]
    .map((item) => item.toLowerCase())
    .join("::");

const pruneRetrievalCache = () => {
  const now = Date.now();

  for (const [cacheKey, entry] of retrievalCache.entries()) {
    if (now - entry.timestamp >= CACHE_TTL_MS) {
      retrievalCache.delete(cacheKey);
    }
  }

  while (retrievalCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = retrievalCache.keys().next().value;

    if (!oldestKey) {
      break;
    }

    retrievalCache.delete(oldestKey);
  }
};

const cacheCleanupTimer = setInterval(pruneRetrievalCache, CACHE_TTL_MS);
cacheCleanupTimer.unref?.();

const getCachedRetrieval = (key) => {
  const entry = retrievalCache.get(key);

  if (!entry) {
    return null;
  }

  if (Date.now() - entry.timestamp >= CACHE_TTL_MS) {
    retrievalCache.delete(key);
    return null;
  }

  return entry.payload;
};

const setCachedRetrieval = (key, payload) => {
  pruneRetrievalCache();

  retrievalCache.set(key, {
    timestamp: Date.now(),
    payload,
  });
};

const collectRetrievalResult = async ({
  disease,
  specificQuery,
  intent,
  userMessage,
  location,
  previousSpecificQuery,
}) => {
  const expandedQuery = buildExpandedQuery({
    disease,
    specificQuery,
    intent,
    previousSpecificQuery,
  });
  const searchQueries = buildSearchQueries({
    disease,
    specificQuery,
    intent,
    userMessage,
    location,
    previousSpecificQuery,
  });
  const settledResponses = await Promise.allSettled([
    fetchPubMedPublications(searchQueries),
    fetchOpenAlexPublications(searchQueries),
    fetchClinicalTrials({
      disease,
      specificQuery,
      location,
      searchQueries,
    }),
  ]);

  const sourceStatus = settledResponses.map((response, index) => ({
    source: SOURCE_NAMES[index],
    ok: response.status === "fulfilled",
    error:
      response.status === "rejected"
        ? response.reason?.message || "Unknown retrieval error"
        : "",
  }));
  const successfulSources = sourceStatus.filter((source) => source.ok).length;

  if (!successfulSources) {
    const error = new Error(
      "Medical sources are currently unavailable. Please try again shortly.",
    );
    error.statusCode = 503;
    error.sourceStatus = sourceStatus;
    throw error;
  }

  const pubmedPublications =
    settledResponses[0].status === "fulfilled" ? settledResponses[0].value : [];
  const openAlexPublications =
    settledResponses[1].status === "fulfilled" ? settledResponses[1].value : [];
  const trials =
    settledResponses[2].status === "fulfilled" ? settledResponses[2].value : [];

  const rankedPublications = rankPublications(
    deduplicatePublications([...pubmedPublications, ...openAlexPublications]),
    expandedQuery,
  );
  const rankedTrials = rankTrials(trials, location, expandedQuery);
  const confidence = buildConfidence(rankedPublications, rankedTrials);
  const references = buildReferences({
    publications: rankedPublications,
    trials: rankedTrials,
  });

  return {
    expandedQuery,
    searchQueries,
    rankedPublications,
    rankedTrials,
    confidence,
    references,
    retrievalStats: {
      pubmedCandidates: pubmedPublications.length,
      openAlexCandidates: openAlexPublications.length,
      totalPublicationCandidates:
        pubmedPublications.length + openAlexPublications.length,
      trialCandidates: trials.length,
    },
    candidatePool: {
      total:
        pubmedPublications.length + openAlexPublications.length + trials.length,
      filtered: rankedPublications.length + rankedTrials.length,
    },
    sourceStatus,
  };
};

const deduplicatePublications = (publications) => {
  const seen = new Set();

  return publications.filter((publication) => {
    const signature = `${
      publication.url || publication.id || publication.title
    }-${publication.year || "na"}`
      .toLowerCase()
      .trim();

    if (seen.has(signature)) {
      return false;
    }

    seen.add(signature);
    return true;
  });
};

const rankPublications = (publications, expandedQuery) => {
  const expandedTerms = expandedQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 2);

  return publications
    .map((publication) => {
      const haystack = [
        publication.title,
        publication.abstract,
        publication.journal,
        publication.authors.join(" "),
      ]
        .join(" ")
        .toLowerCase();
      const exactPhraseBoost = haystack.includes(expandedQuery.toLowerCase())
        ? 4
        : 0;
      const matchedTerms = expandedTerms.filter((term) =>
        haystack.includes(term),
      ).length;
      const recencyBoost =
        publication.year && publication.year >= new Date().getFullYear() - 3
          ? 2
          : publication.year && publication.year >= new Date().getFullYear() - 7
            ? 1
            : 0;
      const sourceBoost = publication.source === "PubMed" ? 2 : 1;
      const citationBoost =
        publication.citedByCount > 300
          ? 2
          : publication.citedByCount > 50
            ? 1
            : 0;
      const abstractBoost = publication.abstract ? 1 : 0;

      return {
        ...publication,
        score:
          exactPhraseBoost +
          matchedTerms * 2 +
          recencyBoost +
          sourceBoost +
          abstractBoost +
          citationBoost,
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_PUBLICATIONS);
};

const rankTrials = (trials, location, expandedQuery) => {
  const normalizedLocation = location.toLowerCase();
  const terms = expandedQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((item) => item.length > 2);

  return trials
    .map((trial) => {
      let score = 0;
      const haystack =
        `${trial.title} ${trial.eligibility || ""} ${trial.phase || ""}`.toLowerCase();

      if (trial.status === "RECRUITING") {
        score += 3;
      } else if (trial.status === "NOT_YET_RECRUITING") {
        score += 2;
      } else if (trial.status === "ACTIVE_NOT_RECRUITING") {
        score += 1;
      }

      if (
        normalizedLocation &&
        trial.location.toLowerCase().includes(normalizedLocation)
      ) {
        score += 2;
      }

      score += terms.filter((term) => haystack.includes(term)).length;

      return {
        ...trial,
        score,
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_TRIALS);
};

const buildConfidence = (publications, trials) => {
  const supportingPapers = publications.length;
  const recentPapers = publications.filter(
    (publication) =>
      publication.year && publication.year >= new Date().getFullYear() - 5,
  ).length;
  const recruitingTrials = trials.filter(
    (trial) =>
      trial.status === "RECRUITING" || trial.status === "NOT_YET_RECRUITING",
  ).length;

  let score = 0;

  if (supportingPapers >= 6) score += 2;
  else if (supportingPapers >= 3) score += 1;

  if (recentPapers >= 4) score += 2;
  else if (recentPapers >= 2) score += 1;

  if (recruitingTrials >= 2) score += 2;
  else if (recruitingTrials >= 1) score += 1;

  const label = score >= 5 ? "HIGH" : score >= 3 ? "MEDIUM" : "LOW";

  return {
    label,
    score,
    metrics: {
      supportingPapers,
      recentPapers,
      recruitingTrials,
    },
  };
};

const buildReferences = ({ publications, trials }) => [
  ...publications.map((publication) => ({
    title: publication.title,
    authors: publication.authors,
    year: publication.year,
    platform: publication.source,
    url: publication.url,
    snippet: publication.snippet || publication.abstract?.slice(0, 220) || "",
  })),
  ...trials.map((trial) => ({
    title: trial.title,
    authors: [],
    year: null,
    platform: trial.source,
    url: trial.url,
    snippet: trial.eligibility?.slice(0, 220) || trial.status,
  })),
];

const hydrateSearchInput = async (input) => {
  const {
    patientName,
    disease: structuredDisease,
    intent: structuredIntent,
    specificQuery: structuredSpecificQuery,
    location: structuredLocation,
    userMessage,
    conversationId,
  } = input;

  const recentContext = conversationId
    ? await getRecentConversationContext({
        conversationId,
        limit: 6,
      })
    : [];
  const latestContext = recentContext[recentContext.length - 1] || {};
  const inferredContext = await extractMedicalContext({
    userMessage: [structuredSpecificQuery, userMessage].filter(Boolean).join(". "),
    recentContext,
    structuredDisease,
    structuredIntent,
    structuredLocation,
  });

  const disease = structuredDisease || inferredContext.disease || latestContext.disease || "";
  const intent = structuredIntent || inferredContext.intent || latestContext.intent || "";
  const location =
    structuredLocation || inferredContext.location || latestContext.location || "";
  const previousSpecificQuery = latestContext.specificQuery || "";
  const effectiveQuery = buildEffectiveQuery({
    specificQuery: structuredSpecificQuery,
    userMessage,
    previousSpecificQuery,
  });
  const patient = patientName || latestContext.patientName || "";

  return {
    patientName: patient,
    disease,
    intent,
    location,
    effectiveQuery,
    previousSpecificQuery,
    recentContext,
  };
};

export const handleSearch = async (req, res, next) => {
  try {
    const normalizedInput = extractStructuredInput(req.body);
    const resolvedConversationId =
      normalizedInput.conversationId || generateConversationId();
    const hydratedInput = await hydrateSearchInput({
      ...normalizedInput,
      conversationId: resolvedConversationId,
    });
    const {
      patientName,
      disease,
      intent,
      location,
      effectiveQuery,
      previousSpecificQuery,
      recentContext,
    } = hydratedInput;

    if (!disease || !effectiveQuery) {
      return res.status(400).json({
        error:
          "Please include a research question. The system could not confidently determine the disease context from this message.",
      });
    }

    const retrievalCacheKey = buildRetrievalCacheKey({
      disease,
      specificQuery: effectiveQuery,
      location,
      intent,
      previousSpecificQuery,
    });
    const cachedRetrieval = getCachedRetrieval(retrievalCacheKey);
    const retrievalResult =
      cachedRetrieval ||
      (await (async () => {
        const inFlight = retrievalInFlight.get(retrievalCacheKey);

        if (inFlight) {
          return inFlight;
        }

        const retrievalPromise = collectRetrievalResult({
          disease,
          specificQuery: effectiveQuery,
          intent,
          userMessage: normalizedInput.userMessage,
          location,
          previousSpecificQuery,
        });

        retrievalInFlight.set(retrievalCacheKey, retrievalPromise);

        try {
          const result = await retrievalPromise;
          setCachedRetrieval(retrievalCacheKey, result);
          return result;
        } finally {
          retrievalInFlight.delete(retrievalCacheKey);
        }
      })());
    const {
      expandedQuery,
      searchQueries,
      rankedPublications,
      rankedTrials,
      confidence,
      references,
      retrievalStats,
      candidatePool,
      sourceStatus,
    } = retrievalResult;
    const aiSummary = await generateResearchSummary({
      patientName,
      disease,
      intent,
      specificQuery: effectiveQuery,
      userMessage: normalizedInput.userMessage,
      location,
      expandedQuery,
      publications: rankedPublications,
      trials: rankedTrials,
      recentContext,
      confidence,
      references,
    });

    const payload = {
      conversationId: resolvedConversationId,
      input: {
        patientName,
        disease,
        intent,
        specificQuery: effectiveQuery,
        location,
        userMessage: normalizedInput.userMessage,
        expandedQuery,
        searchQueries,
        previousSpecificQuery,
      },
      retrievalStats,
      candidatePool,
      publications: rankedPublications,
      trials: rankedTrials,
      aiSummary,
      confidence,
      references,
      conversation: recentContext,
      cached: Boolean(cachedRetrieval),
      sourceStatus,
    };

    void saveConversation({
      conversationId: resolvedConversationId,
      patientName,
      disease,
      intent,
      specificQuery: effectiveQuery,
      location,
      expandedQuery,
      response: aiSummary,
      references,
    });

    return res.json(payload);
  } catch (error) {
    return next(error);
  }
};
