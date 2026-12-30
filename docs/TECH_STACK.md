# ScholarEase Technology Stack

This document describes the **target technology stack** for growing ScholarEase into a larger, maintainable platform. It is an architecture direction, not a claim that every listed technology is already implemented.

For the currently running application and setup instructions, see the [main README](../README.md).

## Architecture Goals

- Keep the stack aligned with the project's existing Node.js, Express, and MongoDB experience.
- Add TypeScript incrementally to improve reliability as the codebase grows.
- Separate the web interface, API, and long-running background work.
- Start as a modular application; split services only when real scale or operational needs justify it.
- Keep externally collected or AI-generated scholarship information unpublished until validated and reviewed.

## Target Stack

| Area | Target technology | Role |
| --- | --- | --- |
| Web application | Next.js, React, TypeScript | Public scholarship pages, student experiences, and admin dashboard |
| API | Node.js, Express, TypeScript | Versioned REST API, authentication, authorization, and business logic |
| Database | MongoDB, Mongoose | Users, profiles, scholarships, saved items, and review data |
| Validation | Zod | Validate request data and share typed schemas where appropriate |
| UI styling | Tailwind CSS | Consistent responsive components and page styling |
| Authentication | Passport.js and secure server-side sessions | Login and role-aware access; retain or migrate the existing Passport flows deliberately |
| Background jobs | BullMQ and Redis, when needed | Scheduled scraping, AI extraction, retries, and other long-running tasks |
| Scraping | Node.js worker with Playwright or a suitable HTTP parser | Collect permitted public scholarship information |
| AI integration | Server-side provider adapter | Extract and normalize scholarship fields or power assistant features |
| Testing | Vitest, Supertest, and Playwright | Unit, API integration, and browser end-to-end tests |

Use the existing Joi validation during the transition if replacing it would add risk. Standardize on one validation approach per API boundary rather than maintaining duplicate schemas indefinitely.

## High-Level Design

```text
Browser
  |
  +-- Next.js web app (public pages, student dashboard, admin UI)
           |
           +-- Express REST API (/api/v1)
                    |
                    +-- MongoDB
                    |
                    +-- Redis/BullMQ (add when background jobs are introduced)
                              |
                              +-- Worker (scraping, AI-assisted extraction)
```

The browser should call the Express API for protected data and actions. Keep API credentials, database access, scraping, and AI-provider calls on the server; do not expose secrets in frontend code.

## Suggested Repository Layout

Adopt a workspace layout when the new frontend is introduced. Move existing files in small, reviewable steps rather than reorganizing the entire application at once.

```text
apps/
  web/                 # Next.js + React + TypeScript
  api/                 # Express + TypeScript REST API
  worker/              # Background jobs, added when needed
packages/
  shared/              # Shared types and validation schemas, if useful
```

## API and Data Conventions

- Prefix endpoints with `/api/v1` so the API can evolve without breaking older clients.
- Keep route handlers thin; put business rules in service modules and database access behind model/repository boundaries.
- Validate all incoming data on the server. Treat browser validation as a usability aid, not a security boundary.
- Use consistent response and error formats, pagination for growing lists, and explicit authorization checks.
- Add MongoDB indexes based on measured query patterns; review indexes as filters and data volume grow.
- Keep scholarship source, collection time, verification status, and original source URL with imported records.

## Scraper and AI Workflow

Scraping and AI enrichment should be asynchronous worker jobs, not work performed in a user's web request:

1. Collect only from sources whose terms and access rules permit it; use reasonable request rates.
2. Save the original source and raw collection metadata for traceability.
3. Extract structured fields and validate them against the scholarship schema.
4. Detect likely duplicates and flag missing, stale, or uncertain details.
5. Store imported records as pending review; require an admin to approve before public listing.
6. Record job outcomes and errors, and make retries safe so a repeated job does not create duplicate scholarships.

AI output is untrusted input. Verify dates, eligibility, amounts, and application links against the source before publishing. Do not promise autonomous, error-free scholarship ingestion.

## Security and Operations

- Keep secrets in environment variables or a managed secret store; never commit them.
- Use HTTPS in production, secure HTTP-only cookies, and a specific CORS allowlist.
- Protect session-based state-changing requests against CSRF and apply rate limits to authentication and expensive endpoints.
- Enforce student/admin authorization on the API, not only by hiding frontend controls.
- Add structured logs, health checks, and monitoring as deployment needs grow; avoid logging passwords, tokens, or sensitive profile data.
- Restrict scraper destinations and validate URLs to reduce the risk of server-side request forgery.
- Back up the database and test restoration before relying on production data.

## Incremental Upgrade Plan

1. **Continue stabilizing the app:** address security and reliability issues, document behavior, and add tests around important flows.
2. **Introduce TypeScript in the API:** configure strict checks and migrate modules gradually while keeping routes working.
3. **Harden the versioned API:** improve consistent validation, errors, pagination, and authorization as new endpoints are added.
4. **Add worker infrastructure when required:** introduce Redis and BullMQ with one bounded background workflow, such as admin-triggered scholarship imports.
5. **Add AI-assisted processing carefully:** use schema validation, source traceability, duplicate checks, and admin approval.
6. **Scale based on evidence:** use monitoring and measured bottlenecks to decide whether to optimize, add caching/search, or separate services.

The public, student, and admin Next.js pages are now migrated incrementally, while EJS remains available. Preserve a working production path and verify changes against the existing Express authorization and session behavior.

## Current Versus Planned

The existing application is a Node.js/Express app using EJS, MongoDB/Mongoose, Passport, and Joi. A separate Next.js + TypeScript frontend lives in `apps/web` and now includes public, student, and admin pages. Express remains the database and session authority; the frontend reaches it through same-origin rewrites to `/api/v1` and `/auth`. The home page uses public scholarship/story highlight data and server-side GNews access. Migrating the Express backend to TypeScript, adding Redis/BullMQ workers, and implementing the AI/scraping pipeline remain future work.
