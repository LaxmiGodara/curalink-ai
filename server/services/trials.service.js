import { httpClient } from "./http.service.js";

const TRIALS_URL = "https://clinicaltrials.gov/api/v2/studies";
const MAX_TRIAL_CANDIDATES = 120;
const MAX_ELIGIBILITY_LENGTH = 1200;

const truncateText = (value, maxLength) => {
  if (typeof value !== "string") {
    return "";
  }

  const normalized = value.trim().replace(/\s+/g, " ");

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}...`;
};

export const fetchClinicalTrials = async ({
  disease,
  specificQuery,
  location,
  searchQueries = [],
}) => {
  const queries = [
    ...new Set(
      [
        [specificQuery, disease, location].filter(Boolean).join(" "),
        ...searchQueries,
      ].filter(Boolean),
    ),
  ].slice(0, 4);

  const responses = await Promise.allSettled(
    queries.map((query) =>
      httpClient.get(TRIALS_URL, {
        params: {
          "query.cond": disease,
          "query.term": query,
          pageSize: 40,
          format: "json",
        },
        timeout: 10000,
      }),
    ),
  );

  const studies = responses
    .flatMap((response) =>
      response.status === "fulfilled" ? response.value.data?.studies || [] : [],
    )
    .slice(0, MAX_TRIAL_CANDIDATES);
  const seen = new Set();

  return studies
    .map((study, index) => {
      const protocol = study.protocolSection || {};
      const nctId = protocol?.identificationModule?.nctId || "";
      const allLocations = protocol?.contactsLocationsModule?.locations || [];
      const firstLocation = allLocations[0] || {};
      const contact =
        protocol?.contactsLocationsModule?.centralContacts?.[0] || {};
      const eligibility =
        protocol?.eligibilityModule?.eligibilityCriteria ||
        protocol?.eligibilityModule?.healthyVolunteers;

      return {
        id: nctId || `trial-${index}`,
        title: protocol?.identificationModule?.briefTitle || "Untitled trial",
        status: protocol?.statusModule?.overallStatus || "UNKNOWN",
        phase:
          protocol?.designModule?.phases?.join(", ") ||
          protocol?.designModule?.studyType ||
          "",
        location:
          firstLocation.facility ||
          [firstLocation.city, firstLocation.state, firstLocation.country]
            .filter(Boolean)
            .join(", ") ||
          "No location available",
        locations: allLocations
          .slice(0, 5)
          .map(
            (entry) =>
              entry.facility ||
              [entry.city, entry.state, entry.country].filter(Boolean).join(", "),
          )
          .filter(Boolean),
        eligibility: truncateText(eligibility, MAX_ELIGIBILITY_LENGTH),
        contact: {
          name: contact.name || "",
          phone: contact.phone || "",
          email: contact.email || "",
        },
        source: "ClinicalTrials.gov",
        url: nctId ? `https://clinicaltrials.gov/study/${nctId}` : "",
      };
    })
    .filter((trial) => {
      const key = trial.id || trial.title;

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
};
