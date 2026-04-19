import express from "express";
import cors from "cors";
import axios from "axios";
import { parseStringPromise } from "xml2js";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

/* =========================
   SAFE AI FUNCTION
========================= */
const buildFallbackSummary = (query, publications, trials) => {
  const latestPublication = publications[0];
  const recruitingTrials = trials.filter(
    (trial) => trial.status === "RECRUITING",
  );

  const overview = `Condition Overview: Results for "${query}" include ${publications.length} research papers and ${trials.length} clinical trials.`;
  const researchInsights = latestPublication
    ? `Research Insights: A leading paper is "${latestPublication.title}" published in ${latestPublication.year} in ${latestPublication.journal}.`
    : "Research Insights: No publication details were available for this search.";
  const trialsSummary = recruitingTrials.length
    ? `Clinical Trials Summary: ${recruitingTrials.length} of the top trials are currently recruiting.`
    : "Clinical Trials Summary: None of the top trials are currently marked as recruiting.";

  return [overview, researchInsights, trialsSummary].join("\n\n");
};

const generateAIResponse = async (query, publications, trials) => {
  if (!process.env.HF_API_KEY) {
    return buildFallbackSummary(query, publications, trials);
  }

  try {
    const prompt = `
User Query: ${query}

Publications:
${publications.map((p) => `- ${p.title} (${p.year})`).join("\n")}

Clinical Trials:
${trials.map((t) => `- ${t.title} (${t.status})`).join("\n")}

Give structured summary:
1. Condition Overview
2. Research Insights
3. Clinical Trials Summary
`;

    const response = await axios.post(
      "https://router.huggingface.co/hf-inference/models/facebook/bart-large-cnn",
      { inputs: prompt },
      {
        headers: {
          Authorization: `Bearer ${process.env.HF_API_KEY}`,
        },
        timeout: 15000,
      },
    );

    return (
      response.data?.[0]?.summary_text ||
      buildFallbackSummary(query, publications, trials)
    );
  } catch (error) {
    console.log(
      "AI ERROR:",
      error.response?.status
        ? `${error.response.status} ${error.message}`
        : error.message,
    );
    return buildFallbackSummary(query, publications, trials);
  }
};

/* =========================
   MAIN ROUTE
========================= */
app.post("/search", async (req, res) => {
  try {
    const { query } = req.body;
    const normalizedQuery = query?.trim();

    if (!normalizedQuery) {
      return res.status(400).json({ error: "Query is required" });
    }

    /* ---------- PUBMED ---------- */
    const searchRes = await axios.get(
      "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi",
      {
        params: {
          db: "pubmed",
          term: normalizedQuery,
          retmax: 20,
          retmode: "json",
        },
      },
    );

    const ids = searchRes.data.esearchresult.idlist;
    let articles = [];

    if (ids.length > 0) {
      const fetchRes = await axios.get(
        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi",
        {
          params: {
            db: "pubmed",
            id: ids.join(","),
            retmode: "xml",
          },
        },
      );

      const parsed = await parseStringPromise(fetchRes.data);
      articles = parsed?.PubmedArticleSet?.PubmedArticle || [];
    }

    /* ---------- CLEAN DATA ---------- */
    const publications = articles.map((item) => {
      const article = item?.MedlineCitation?.[0]?.Article?.[0];

      let title = "No title";

      if (typeof article?.ArticleTitle === "string") {
        title = article.ArticleTitle;
      } else if (article?.ArticleTitle?.[0]?._) {
        title = article.ArticleTitle[0]._;
      }

      return {
        title,
        journal: article?.Journal?.[0]?.Title?.[0] || "No journal",
        year:
          article?.Journal?.[0]?.JournalIssue?.[0]?.PubDate?.[0]?.Year?.[0] ||
          "No year",
      };
    });

    /* ---------- SAFE RANKING ---------- */
    const rankedPublications = publications
      .map((item) => {
        let score = 0;
        const title = String(item.title);

        if (title.toLowerCase().includes(normalizedQuery.toLowerCase())) {
          score += 2;
        }

        const year = parseInt(item.year, 10);
        if (year >= 2020) score += 2;
        else if (year >= 2015) score += 1;

        return { ...item, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    /* ---------- CLINICAL TRIALS ---------- */
    const trialsRes = await axios.get(
      "https://clinicaltrials.gov/api/v2/studies",
      {
        params: {
          "query.cond": normalizedQuery,
          pageSize: 5,
          format: "json",
        },
      },
    );

    const studies = trialsRes.data.studies || [];

    const trials = studies.map((study) => {
      const protocol = study.protocolSection;

      return {
        title: protocol?.identificationModule?.briefTitle || "No title",
        status: protocol?.statusModule?.overallStatus || "Unknown",
        location:
          protocol?.contactsLocationsModule?.locations?.[0]?.facility ||
          "No location",
      };
    });

    const rankedTrials = trials
      .map((item) => {
        let score = 0;

        if (item.status === "RECRUITING") score += 2;

        return { ...item, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    /* ---------- AI CALL ---------- */
    const aiSummary = await generateAIResponse(
      normalizedQuery,
      rankedPublications,
      rankedTrials,
    );

    res.json({
      publications: rankedPublications,
      trials: rankedTrials,
      aiSummary,
    });
  } catch (error) {
    console.log("MAIN ERROR:", error.message);
    res.status(500).json({ error: "Server error" });
  }
});

app.listen(5000, () => console.log("Server running on port 5000"));
