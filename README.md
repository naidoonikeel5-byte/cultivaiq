# CultivaIQ

**See the future. Protect the harvest.**

CultivaIQ is an AI-powered agricultural intelligence platform concept for greenhouse and commercial farming. Its first milestone is a tomato greenhouse MVP demonstrating an evidence-led workflow: observe a signal, investigate possible causes, map consequences, compare responses, validate safety, ask the farmer, record the decision and follow up on outcomes.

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
- RootTrace investigation review with evidence, uncertainty, competing causes, inspection request and incident timeline.
- ChainReaction qualitative consequence chain that avoids unsupported yield and revenue estimates.
- FutureSight scenario comparison with explicit assumptions and limitations.
- DecisionPassport creation and farmer approval/rejection tracking.
- Simulated live sensors and an interactive 2D greenhouse zone map.
- FarmDNA, FarmShield, FarmFinance and Farm Memory MVP foundations, explicitly labelled as in development.
- Browser-local persistence for demo records. No server, authentication, multi-tenant isolation, physical device control or external AI/weather integration is connected yet.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` for a production bundle and `npm run preview` to serve it locally.

## Technology

React, TypeScript, Vite, Recharts, Lucide icons and custom CSS. The MVP is frontend-only. The planned backend is Python/FastAPI with PostgreSQL; see [ARCHITECTURE.md](ARCHITECTURE.md).

## Product direction

Predict. Prevent. Protect. Improve. The platform should earn trust through traceable evidence, configurable crop rules, qualified human oversight, uncertainty ranges, safety validation and measured outcomes. Future modules must be introduced only when the data and validation support them.

## Attribution

See [OWNERSHIP.md](OWNERSHIP.md). This repository is intended to remain private during initial development. Do not add an open-source licence without the owner's approval.
