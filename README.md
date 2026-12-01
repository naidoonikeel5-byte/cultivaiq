# CultivaIQ

**See the future. Protect the harvest.**

CultivaIQ is an AI-powered agricultural intelligence platform concept for greenhouse and commercial farming. Its first milestone is a tomato greenhouse MVP demonstrating an evidence-led workflow: observe a signal, investigate possible causes, map consequences, compare responses, validate safety, ask the farmer, record the decision and follow up on outcomes.

**[Launch the CultivaIQ browser demo](https://cultivaiq-demo.naidoonikeel5.chatgpt.site)** · [Open the private GitHub source](https://github.com/naidoonikeel5-byte/cultivaiq)

> CultivaIQ was originally conceptualised and created by Nikeel Naidoo. The platform was envisioned to transform agriculture through artificial intelligence, predictive intelligence, agricultural resilience, intelligent decision-making and continuous learning.
>
> Founder, original concept creator and project owner: Nikeel Naidoo.
>
> Developed under the direction of Nikeel Naidoo with AI-assisted software engineering.
>
> Copyright © 2026 Nikeel Naidoo. All rights reserved.

This is proprietary application code. No open-source licence is granted. Demo farm readings, cases, scenario costs and operational records are illustrative, not real agricultural facts or advice.

## Current milestone

A locally runnable React + TypeScript MVP UI with:

- Command Centre for demo farm status and simulated sensor trends.
- AI Farm Manager chat with voice input and spoken replies. In the public demo it uses deterministic rules over simulated readings; the optional server-side language-model layer is disabled unless an operator configures a provider.
- RootTrace investigation review with evidence, uncertainty, competing causes, inspection request and incident timeline.
- ChainReaction qualitative consequence chain that avoids unsupported yield and revenue estimates.
- FutureSight scenario comparison with explicit assumptions and limitations.
- DecisionPassport records evidence and FarmGuardian checks, demo approval or rejection, inspection notes and an evidence-backed follow-up assessment.
- Farm Memory searches local demo assessments and synced, organisation-scoped outcomes.
- Simulated live sensors and an interactive 2D greenhouse zone map.
- Twelve selectable hypothetical incidents that create RootTrace scenario records; injected readings and scenario assumptions are labelled and do not represent observed farm events.
- Device Management registers simulated devices and organisation-scoped physical device setup records; hardware protocols are not connected and no secrets are collected.
- Live Sensor Monitoring reports reading freshness from timestamps with a 15-minute limit and surfaces suspect/missing/future data; these checks do not establish device connectivity or crop health.
- Weather & Climate can retrieve NASA POWER daily temperature, precipitation and humidity estimates for user-selected coordinates through the configured local API.
- FarmDNA stores tomato profile and source-cited threshold drafts per organisation. Draft sources are not verified and draft thresholds do not activate alerts.
- FarmDNA, FarmShield and FarmFinance MVP foundations, explicitly labelled as in development.
- Browser-local persistence remains for demo mode. Signed-in organisations can store simulated readings, RootTrace snapshots, device registry entries and crop-profile drafts through the API, alongside DecisionPassport records. NASA POWER is queried only on request and results are not persisted. Physical device control and Open-Meteo forecasts are not connected. The public browser demo may lag the GitHub source while the hosted source repository is synchronized.

## Run locally

Set `VITE_API_BASE_URL=http://localhost:8000` in `.env.local` to enable account access and server-backed features. Start the API as described in [DEVELOPMENT.md](DEVELOPMENT.md).

Requirements: Node.js 24 and npm.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` for a production bundle and `npm run preview` to serve it locally.

Use `npm test` for the engine and decision workflow tests. The API suite runs with `python -m unittest backend.test_app` after installing `backend/requirements-dev.txt`. Set `VITE_API_BASE_URL` in `.env.local` to the running API origin, then restart Vite to enable account sign-in and server-saved DecisionPassports.

The [CultivaIQ browser demo](https://cultivaiq-demo.naidoonikeel5.chatgpt.site) is a public illustrative preview; it is not connected to a production farm API. The canonical source is the private `naidoonikeel5-byte/cultivaiq` GitHub repository.

The optional local identity API supports registration and organisation access. The demo UI still uses browser-local records. See [DEVELOPMENT.md](DEVELOPMENT.md).

## Technology

React, TypeScript, Vite, Recharts, Lucide icons and custom CSS. The demo uses browser-local simulation. The optional FastAPI service supports accounts, organisations, FarmBrain questions and persistent DecisionPassports with an append-only event history. The FarmBrain language layer can use an operator-configured OpenAI-compatible endpoint; it is off by default. See [DEVELOPMENT.md](DEVELOPMENT.md) and [docs/ai-architecture.md](docs/ai-architecture.md).

## Product direction

Predict. Prevent. Protect. Improve. The platform should earn trust through traceable evidence, configurable crop rules, qualified human oversight, uncertainty ranges, safety validation and measured outcomes. Future modules must be introduced only when the data and validation support them.

## Attribution

See [OWNERSHIP.md](OWNERSHIP.md). This repository is intended to remain private during initial development. Do not add an open-source licence without the owner's approval.
