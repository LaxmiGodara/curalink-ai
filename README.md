# CuraLink AI

## Overview

CuraLink AI is an AI-powered medical research assistant designed to help users explore evidence-based medical information through a structured and conversational workflow.

The application accepts a disease, research intent, optional patient and location context, and follow-up questions. It then gathers relevant medical publications and clinical trials, ranks the evidence, and returns a structured summary with source attribution.

This product is intended to feel like a research companion rather than a generic chatbot. Its purpose is to support clearer decision-making, faster evidence review, and more meaningful follow-up exploration.

## Application Goals

- Help users search medical evidence using both structured inputs and natural-language questions.
- Combine publications and clinical trials into one research experience.
- Provide source-backed, structured answers instead of generic AI output.
- Preserve conversation context for follow-up medical research questions.
- Present complex research results in a format that is understandable to non-technical users.

## Core Capabilities

- Disease-aware query expansion
- Multi-source medical evidence retrieval
- Clinical trial discovery
- Evidence ranking and filtering
- Structured AI summaries
- Source attribution with supporting snippets
- Follow-up aware conversation flow

## Major Modules

### 1. Search Intake

This module collects:

- Patient name (optional)
- Disease
- Intent
- Specific research query
- Location (optional)
- Natural-language follow-up

It supports both direct structured entry and conversational follow-up usage.

### 2. Context Understanding

This module determines the active research context by combining:

- Current user inputs
- Prior conversation context
- Medical keyword extraction
- Open-source LLM-assisted context interpretation

Its role is to make follow-up questions meaningful and context-aware.

### 3. Publication Retrieval

This module retrieves research publications from:

- PubMed
- OpenAlex

It expands the search into multiple query variants, collects a broad candidate pool, removes duplicates, and ranks the final set by relevance, recency, and evidence strength.

### 4. Clinical Trial Retrieval

This module retrieves clinical studies from:

- ClinicalTrials.gov

It searches for relevant trials using disease and query context, then organizes trial details such as status, eligibility, location, and contact data.

### 5. Evidence Ranking

This module scores retrieved publications and trials using factors such as:

- Query relevance
- Publication recency
- Source reliability
- Citation signals
- Trial recruiting status
- Location relevance when applicable

This ensures the user sees focused, useful results rather than raw API output.

### 6. AI Summary Generation

This module uses an open-source or custom model path to generate:

- Condition Overview
- Research Insights
- Clinical Trials Summary
- Source Attribution

It is designed to remain evidence-constrained and avoid unsupported claims.

### 7. Conversation Memory

This module stores prior searches and responses so the system can:

- Continue multi-turn medical research conversations
- Reuse disease and intent context
- Support follow-up questions more naturally

### 8. Frontend Research Workspace

This module provides the user interface for:

- Search intake
- Chat history
- Publication review
- Trial review
- Reasoning summary
- Evidence references

It is designed to keep research, follow-up questions, and source review in one workspace.

## End-to-End Workflow

1. The user enters a disease, question, or follow-up message.
2. The system interprets the active medical context.
3. The backend expands the query into broader disease-aware variants.
4. Publications are retrieved from PubMed and OpenAlex.
5. Clinical trials are retrieved from ClinicalTrials.gov.
6. Results are deduplicated, filtered, and ranked.
7. The AI layer produces a structured evidence summary.
8. Sources, publications, trials, and conversation context are returned to the frontend.
9. The user can continue with follow-up questions in the same research flow.

## User-Facing Output

Each response is designed to include:

- Condition overview
- Research insights
- Clinical trials summary
- Source attribution

Supporting data presented in the interface includes:

- Publication title, year, authors, source, abstract/snippet, and URL
- Trial title, recruiting status, eligibility, location, contact details, and URL
- Evidence confidence indicators
- Candidate pool statistics

## Technology Stack

### Frontend

- React
- Zustand
- React Router

### Backend

- Node.js
- Express

### Database

- MongoDB

### External Research Sources

- PubMed API
- OpenAlex API
- ClinicalTrials.gov API

### AI / Model Layer

- Open-source LLM pathway through Ollama and/or Hugging Face

## Business Value

CuraLink AI helps reduce the effort required to move from a medical question to a source-backed research answer.

It can support use cases such as:

- Rapid evidence review
- Clinical research exploration
- Follow-up analysis on treatments or supplements
- Trial discovery by condition and location
- Structured research demonstrations for stakeholders

## Project Structure

```text
CuraLink AI/
|-- client/   Frontend application
|-- server/   Backend APIs, retrieval logic, AI orchestration, and persistence
```

## Environment Configuration

Use the example files below when preparing local or deployed environments:

- `client/.env.example`
- `server/.env.example`

### Frontend Environment

- `REACT_APP_API_URL` - public URL of the deployed backend API

### Backend Environment

- `HOST` - bind address for the backend service
- `PORT` - backend service port
- `MONGODB_URI` - MongoDB connection string
- `CORS_ORIGIN` - allowed frontend origin for browser API access
- `SERVE_CLIENT_BUILD` - whether Express should serve the built frontend
- `CLIENT_BUILD_DIR` - path to the frontend build output when served by Express
- `OLLAMA_BASE_URL` - local or hosted Ollama endpoint
- `OLLAMA_MODEL` - model name used through Ollama
- `HF_API_KEY` - Hugging Face API token when using Hugging Face inference
- `HF_MODEL` - Hugging Face model identifier

## Deployment Readiness

The repository is prepared to deploy from the root:

1. `npm install`
2. `npm run build`
3. `npm start`

Root scripts install both applications, build the frontend, and start the backend.

For single-service deployment, keep `SERVE_CLIENT_BUILD=true`. In that mode:

- Express serves the built React application
- API routes remain available under `/api/search`
- health endpoints are available at `/health` and `/ready`

For split deployment:

- deploy the frontend separately using `client`
- deploy the backend separately using `server`
- set `REACT_APP_API_URL` in the frontend to the backend URL
- set `CORS_ORIGIN` in the backend to the deployed frontend URL

## Public Repository Safety

The project is prepared for safe public commit by keeping sensitive files and generated artifacts out of version control through the root `.gitignore`.

Ignored categories include:

- `node_modules`
- `.env` and environment variants
- build and dist outputs
- logs and temporary files

## Summary

CuraLink AI is a full-stack medical research assistant that combines structured intake, multi-source retrieval, evidence ranking, clinical-trial discovery, and open-source AI summarization into a single workflow designed for practical research exploration.
