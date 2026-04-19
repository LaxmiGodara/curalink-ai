import { httpClient } from "./http.service.js";

const GENERATION_TIMEOUT_MS = 60000;
const EXTRACTION_TIMEOUT_MS = 25000;
const DEFAULT_MAX_TOKENS = 800;
const EXTRACTION_MAX_TOKENS = 120;
const PROVIDER_COOLDOWN_MS = 90 * 1000;
const MAX_TRIAL_ELIGIBILITY_LENGTH = 320;
const MAX_REFERENCE_SNIPPET_LENGTH = 220;
const MAX_CONTEXT_QUERY_LENGTH = 180;
const MAX_PROMPT_PUBLICATIONS = 6;
const MAX_PROMPT_TRIALS = 4;
const MAX_PROMPT_REFERENCES = 8;
const providerState = {
  ollama: { failedUntil: 0 },
  huggingFace: { failedUntil: 0 },
};

const MEDICAL_KEYWORDS = [
  "glioblastoma",
  "brain tumor",
  "lung cancer",
  "breast cancer",
  "prostate cancer",
  "colon cancer",
  "colorectal cancer",
  "pancreatic cancer",
  "liver cancer",
  "ovarian cancer",
  "cervical cancer",
  "skin cancer",
  "melanoma",
  "leukemia",
  "lymphoma",
  "multiple myeloma",
  "parkinson's disease",
  "parkinson disease",
  "alzheimer's disease",
  "alzheimer disease",
  "dementia",
  "epilepsy",
  "stroke",
  "heart disease",
  "heart failure",
  "hypertension",
  "diabetes mellitus",
  "diabetes",
  "asthma",
  "copd",
  "arthritis",
  "rheumatoid arthritis",
  "lupus",
  "kidney disease",
  "chronic kidney disease",
  "obesity",
  "depression",
  "anxiety",
  "autism",
  "endometriosis",
  "pcos",
  "covid-19",
  "tuberculosis",
  "hiv",
  "hepatitis",
];

const truncateText = (value, maxLength) => {
  const normalized = normalizePhrase(value);

  if (!normalized || normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}...`;
};

const formatPublications = (publications) =>
  publications
    .slice(0, MAX_PROMPT_PUBLICATIONS)
    .map(
      (publication, index) =>
        `${index + 1}. ${publication.title} | Authors: ${
          publication.authors.join(", ") || "Unknown"
        } | Year: ${publication.year || "Unknown"} | Source: ${
          publication.source
        } | URL: ${publication.url || "Unavailable"}`,
    )
    .join("\n");

const formatTrials = (trials) =>
  trials
    .slice(0, MAX_PROMPT_TRIALS)
    .map(
      (trial, index) =>
        `${index + 1}. ${trial.title} | Status: ${trial.status} | Location: ${
          trial.location
        } | Eligibility: ${
          truncateText(trial.eligibility, MAX_TRIAL_ELIGIBILITY_LENGTH) ||
          "Not provided"
        } | Contact: ${
          [trial.contact?.name, trial.contact?.email, trial.contact?.phone]
            .filter(Boolean)
            .join(", ") || "Not provided"
        } | URL: ${trial.url || "Unavailable"}`,
    )
    .join("\n");

const formatReferences = (references = []) =>
  references
    .slice(0, MAX_PROMPT_REFERENCES)
    .map(
      (reference, index) =>
        `${index + 1}. ${reference.title} | Authors: ${
          reference.authors?.join(", ") || "N/A"
        } | Year: ${reference.year || "N/A"} | Platform: ${
          reference.platform
        } | URL: ${reference.url || "Unavailable"} | Snippet: ${
          truncateText(reference.snippet, MAX_REFERENCE_SNIPPET_LENGTH) ||
          "No snippet available."
        }`,
    )
    .join("\n");

const formatContext = (recentContext) => {
  if (!recentContext.length) {
    return "No previous interactions available.";
  }

  return recentContext
    .map(
      (entry, index) =>
        `${index + 1}. Disease: ${entry.disease} | Intent: ${
          entry.intent || "General evidence"
        } | Query: ${truncateText(entry.specificQuery, MAX_CONTEXT_QUERY_LENGTH)} | Location: ${
          entry.location || "Not provided"
        }`,
    )
    .join("\n");
};

const buildResearchPrompt = ({
  disease,
  specificQuery,
  userMessage,
  location,
  intent,
  publications,
  trials,
  recentContext,
  confidence,
  references,
}) => `
You are an AI medical research assistant.

Rules:
- Use only the provided publications, trials, and past context.
- Do not invent facts or studies.
- If evidence is weak, say so clearly.
- Keep the response concise, clinical, and well structured.
- Mention when the answer is based on publication evidence versus active trials.
- In Source Attribution, cite titles with year, platform, URL, and a short supporting snippet.

User input:
- Disease: ${disease}
- Research question: ${specificQuery}
- Follow-up question: ${userMessage || "Not provided"}
- Intent: ${intent || "General medical evidence"}
- Location: ${location || "Not provided"}
- Confidence label: ${confidence.label}

Conversation context:
${formatContext(recentContext)}

Publications:
${formatPublications(publications)}

Clinical trials:
${formatTrials(trials)}

Source attribution:
${formatReferences(references)}

Write the final answer in exactly this format:
1. Condition Overview
2. Research Insights
3. Clinical Trials Summary
4. Source Attribution
`;

const buildContextExtractionPrompt = ({
  userMessage,
  recentContext,
  structuredDisease,
  structuredIntent,
  structuredLocation,
}) => `
You extract medical search context from user questions.

Return only valid JSON with these keys:
{
  "disease": string,
  "intent": string,
  "location": string
}

Rules:
- Infer the disease if the user implies it.
- Reuse the prior conversation context when the message is a follow-up.
- Keep fields empty when unknown.
- Do not include markdown or commentary.

Structured disease: ${structuredDisease || ""}
Structured intent: ${structuredIntent || ""}
Structured location: ${structuredLocation || ""}
User message: ${userMessage || ""}
Recent context:
${formatContext(recentContext)}
`;

const buildFallbackSummary = ({
  disease,
  specificQuery,
  publications,
  trials,
  confidence,
  references,
}) => {
  const topPublication = publications[0];
  const recruitingTrials = trials.filter(
    (trial) =>
      trial.status === "RECRUITING" || trial.status === "NOT_YET_RECRUITING",
  );

  return [
    `1. Condition Overview\n${disease} was searched with the intent "${specificQuery}". The system found ${publications.length} supporting publications and ${trials.length} clinical trials. Overall evidence confidence is ${confidence.label}.`,
    `2. Research Insights\n${
      topPublication
        ? `A leading publication is "${topPublication.title}" (${topPublication.year || "year unavailable"}) from ${topPublication.source}.`
        : "No high-quality publication could be highlighted from the retrieved sources."
    }`,
    `3. Clinical Trials Summary\n${
      recruitingTrials.length
        ? `${recruitingTrials.length} trial(s) are currently recruiting or not yet recruiting.`
        : "No recruiting or not-yet-recruiting trial was found in the top ranked results."
    }`,
    `4. Source Attribution\n${
      references?.length
        ? references
            .slice(0, 5)
            .map(
              (item, index) =>
                `${index + 1}. ${item.title} (${item.platform}, ${
                  item.year || "N/A"
                }) - ${item.url || "Unavailable"} | ${item.snippet || ""}`,
            )
            .join("\n")
        : "No source references were available."
    }`,
  ].join("\n\n");
};

const safeJsonParse = (text) => {
  if (!text) {
    return null;
  }

  const trimmed = text.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    return null;
  }

  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    return null;
  }
};

const normalizePhrase = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

const hasOllamaConfig = () =>
  Boolean(process.env.OLLAMA_BASE_URL || process.env.OLLAMA_MODEL);

const hasHuggingFaceConfig = () => Boolean(process.env.HF_API_KEY);

const isProviderCoolingDown = (provider) =>
  providerState[provider].failedUntil > Date.now();

const markProviderFailure = (provider) => {
  providerState[provider].failedUntil = Date.now() + PROVIDER_COOLDOWN_MS;
};

const clearProviderFailure = (provider) => {
  providerState[provider].failedUntil = 0;
};

const normalizeDiseaseName = (value) => {
  const normalized = normalizePhrase(value);

  if (!normalized) {
    return "";
  }

  const aliasMap = new Map([
    ["parkinson disease", "Parkinson's disease"],
    ["alzheimer disease", "Alzheimer's disease"],
    ["diabetes", "Diabetes mellitus"],
    ["covid", "COVID-19"],
    ["covid 19", "COVID-19"],
    ["copd", "COPD"],
    ["pcos", "PCOS"],
    ["hiv", "HIV"],
  ]);

  const lower = normalized.toLowerCase();
  const alias = aliasMap.get(lower);

  if (alias) {
    return alias;
  }

  return normalized
    .split(" ")
    .map((part) =>
      /^[a-z]/i.test(part) ? part.charAt(0).toUpperCase() + part.slice(1) : part,
    )
    .join(" ");
};

const guessMedicalContext = ({ userMessage = "", recentContext = [] }) => {
  const text = normalizePhrase(userMessage).toLowerCase();
  const latestContext = recentContext[recentContext.length - 1] || {};
  const diseaseMatch = MEDICAL_KEYWORDS.find((keyword) => text.includes(keyword));
  const disease =
    normalizeDiseaseName(diseaseMatch) ||
    normalizeDiseaseName(
      text.match(
        /\b(?:for|with|in|about|on)\s+([a-z0-9' -]+?(?:cancer|disease|disorder|syndrome|tumor|failure|arthritis|diabetes|melanoma|glioblastoma|dementia|epilepsy|stroke|asthma|copd|obesity|depression|anxiety|hepatitis|tuberculosis|hiv))\b/i,
      )?.[1],
    ) ||
    normalizeDiseaseName(latestContext.disease);

  const intentPatterns = [
    [/clinical trial|trial|study/i, "Clinical trials and active studies"],
    [/latest|new|recent/i, "Latest treatment evidence"],
    [/vitamin|supplement|diet|nutrition/i, "Safety and supportive care evidence"],
    [/researcher|expert/i, "Top researchers and evidence leaders"],
    [/treatment|therapy|drug|immunotherapy|surgery/i, "Treatment effectiveness and options"],
  ];

  const intent =
    intentPatterns.find(([pattern]) => pattern.test(userMessage))?.[1] ||
    latestContext.intent ||
    "";

  const location =
    normalizePhrase(
      userMessage.match(/\b(?:in|near|around|from)\s+([A-Z][a-z]+(?:,\s*[A-Z][a-z]+)*)/)?.[1],
    ) || normalizePhrase(latestContext.location);

  return {
    disease,
    intent,
    location,
  };
};

const shouldAttemptModelExtraction = ({
  userMessage,
  guessedContext,
  structuredDisease,
  structuredIntent,
  structuredLocation,
  recentContext,
}) => {
  if (!userMessage?.trim()) {
    return false;
  }

  if (!hasOllamaConfig() && !hasHuggingFaceConfig()) {
    return false;
  }

  const hasStrongStructuredContext =
    normalizeDiseaseName(structuredDisease) &&
    (normalizePhrase(structuredIntent) || normalizePhrase(structuredLocation));

  if (hasStrongStructuredContext) {
    return false;
  }

  const hasGuessedDisease = Boolean(guessedContext.disease);
  const hasGuessedIntent = Boolean(guessedContext.intent);
  const followUpCue =
    /\b(it|this|that|these|those|can i|what about|how about|and|also)\b/i.test(
      userMessage,
    ) && recentContext.length > 0;

  if (hasGuessedDisease && hasGuessedIntent && !followUpCue) {
    return false;
  }

  return true;
};

const generateWithOllama = async ({
  prompt,
  timeout = GENERATION_TIMEOUT_MS,
  maxTokens = DEFAULT_MAX_TOKENS,
}) => {
  const response = await httpClient.post(
    `${process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434"}/api/generate`,
    {
      model: process.env.OLLAMA_MODEL || "mistral",
      prompt,
      stream: false,
      options: {
        num_predict: maxTokens,
        temperature: 0.2,
      },
    },
    {
      timeout,
    },
  );

  return response.data?.response?.trim() || "";
};

const generateWithHuggingFace = async ({
  prompt,
  timeout = GENERATION_TIMEOUT_MS,
  maxTokens = DEFAULT_MAX_TOKENS,
}) => {
  const model =
    process.env.HF_MODEL || "mistralai/Mistral-7B-Instruct-v0.2";

  const response = await httpClient.post(
    `https://router.huggingface.co/hf-inference/models/${model}`,
    {
      inputs: prompt,
      parameters: {
        max_new_tokens: maxTokens,
        temperature: 0.2,
        return_full_text: false,
      },
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.HF_API_KEY}`,
      },
      timeout,
    },
  );

  const payload = response.data;

  if (Array.isArray(payload) && payload[0]?.generated_text) {
    return payload[0].generated_text.trim();
  }

  if (typeof payload?.generated_text === "string") {
    return payload.generated_text.trim();
  }

  return "";
};

const generateWithConfiguredModel = async ({
  prompt,
  timeout,
  maxTokens,
}) => {
  if (hasOllamaConfig() && !isProviderCoolingDown("ollama")) {
    try {
      const ollamaResult = await generateWithOllama({
        prompt,
        timeout,
        maxTokens,
      });

      if (ollamaResult) {
        clearProviderFailure("ollama");
        return ollamaResult;
      }
    } catch (error) {
      markProviderFailure("ollama");
      console.warn("Ollama generation unavailable:", error.message);
    }
  }

  if (hasHuggingFaceConfig() && !isProviderCoolingDown("huggingFace")) {
    try {
      const hfResult = await generateWithHuggingFace({
        prompt,
        timeout,
        maxTokens,
      });

      if (hfResult) {
        clearProviderFailure("huggingFace");
        return hfResult;
      }
    } catch (error) {
      markProviderFailure("huggingFace");
      console.warn("Hugging Face generation unavailable:", error.message);
    }
  }

  return "";
};

export const extractMedicalContext = async ({
  userMessage,
  recentContext = [],
  structuredDisease = "",
  structuredIntent = "",
  structuredLocation = "",
}) => {
  const guessedContext = guessMedicalContext({
    userMessage,
    recentContext,
  });

  const fallbackContext = {
    disease:
      normalizeDiseaseName(structuredDisease) || guessedContext.disease || "",
    intent:
      normalizePhrase(structuredIntent) || guessedContext.intent || "",
    location:
      normalizePhrase(structuredLocation) || guessedContext.location || "",
  };

  if (
    !shouldAttemptModelExtraction({
      userMessage,
      guessedContext,
      structuredDisease,
      structuredIntent,
      structuredLocation,
      recentContext,
    })
  ) {
    return fallbackContext;
  }

  try {
    const rawResponse = await generateWithConfiguredModel({
      prompt: buildContextExtractionPrompt({
        userMessage,
        recentContext,
        structuredDisease,
        structuredIntent,
        structuredLocation,
      }),
      timeout: EXTRACTION_TIMEOUT_MS,
      maxTokens: EXTRACTION_MAX_TOKENS,
    });
    const parsed = safeJsonParse(rawResponse);

    if (parsed) {
      return {
        disease:
          normalizeDiseaseName(parsed.disease) ||
          fallbackContext.disease,
        intent:
          normalizePhrase(parsed.intent) || fallbackContext.intent,
        location:
          normalizePhrase(parsed.location) || fallbackContext.location,
      };
    }
  } catch (error) {
    console.warn("Context extraction fallback triggered:", error.message);
  }

  return fallbackContext;
};

export const generateResearchSummary = async (input) => {
  const prompt = buildResearchPrompt(input);

  try {
    const response = await generateWithConfiguredModel({
      prompt,
      timeout: GENERATION_TIMEOUT_MS,
      maxTokens: DEFAULT_MAX_TOKENS,
    });

    if (response) {
      return response;
    }
  } catch (error) {
    console.warn("AI generation fallback triggered:", error.message);
  }

  return buildFallbackSummary(input);
};
