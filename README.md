# ScholarEase

<p align="center">
  <img src="apps/web/public/Assets/logo.jpg" alt="ScholarEase logo" width="120">
</p>

<p align="center">
  A scholarship discovery platform that helps students find, filter, save, and apply for education opportunities.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Next.js-React-black?logo=next.js" alt="Next.js">
  <img src="https://img.shields.io/badge/License-ISC-blue" alt="ISC License">
</p>

## Overview

ScholarEase centralizes scholarship information for students across education levels, from Class 1 through post-graduation. The Next.js website provides public scholarship discovery, student accounts and recommendations, success stories, and scholarship administration. Express remains the versioned API, authentication, session, and MongoDB service.

## Features

- Search and filter opportunities by keywords, education, gender, state, category, course, and scholarship type.
- View scholarship eligibility, benefits, documents, deadlines, amounts, regions, and application links.
- Register or sign in with email and password, or use Google OAuth.
- Create a student profile, save scholarships, and track applications.
- Enable profile-based scholarship recommendations.
- Read and submit scholarship success stories.
- Manage scholarships through the admin dashboard.
- Browse education news from GNews; the API key remains on the server.

## Technology

| Area | Technology |
| --- | --- |
| Website | Next.js, React, TypeScript, CSS Modules |
| API | Node.js, Express 5, JavaScript |
| Database | MongoDB, Mongoose |
| Validation | Joi |
| Authentication | Passport Google OAuth, email/password API, express-session |
| Sessions | express-session, connect-mongo |
| News | GNews API |

The browser uses the Next.js app in [`apps/web`](./apps/web/README.md). Same-origin rewrites forward API and OAuth requests to Express. The old EJS website and its static assets have been removed.

## Repository layout

```text
.
├── app.js                     # Express API startup and MongoDB session setup
├── apps/
│   └── web/                   # Next.js website
├── config/
│   ├── passport.js            # Google OAuth strategy
│   └── webOrigin.js           # Frontend origin policy
├── controllers/
│   ├── api.js                 # Student, admin, review, home, and news APIs
│   └── scholarshipApi.js      # Public scholarship browse and filters
├── middleware/
│   └── apiAuth.js             # API authorization and write-origin checks
├── models/                    # Mongoose models
├── routes/
│   ├── api.js                 # Versioned JSON API
│   └── auth.js                # Google OAuth routes
├── utils/
│   └── createAdmin.js         # Initial admin setup
└── schema.js                  # Signup validation
```

## Prerequisites

- Node.js 20 or newer and npm
- MongoDB locally or a MongoDB Atlas cluster
- Google OAuth credentials for Google sign-in (optional)
- A GNews API key for education news (optional)

## Local setup

1. Install the Express API dependencies from the repository root:

   ```bash
   npm install
   ```

2. Create a root `.env` file:

   ```env
   MONGO_URL=mongodb://127.0.0.1:27017/ScholarEase
   SECRET=replace-with-a-long-random-session-secret

   GOOGLE_CLIENT_ID=your-google-client-id
   GOOGLE_CLIENT_SECRET=your-google-client-secret
   GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback
   WEB_ORIGIN=http://localhost:3001

   NEWS_API_KEY=your-gnews-api-key
   ```

3. Start the API from the repository root:

   ```bash
   npm run dev
   ```

   The API listens on port `3000` and starts only after MongoDB connects.

4. In a second terminal, start the website:

   ```bash
   cd apps/web
   npm install
   npm run dev
   ```

   Open `http://localhost:3001`.

In non-production environments, `WEB_ORIGIN` defaults to `http://localhost:3001` when unset. Production must set the exact public frontend origin. See [`apps/web/README.md`](./apps/web/README.md) for frontend configuration.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGO_URL` | Yes | MongoDB connection used by Mongoose and sessions |
| `SECRET` | Yes | Strong secret for signing and encrypting sessions |
| `GOOGLE_CLIENT_ID` | Google sign-in | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google sign-in | Google OAuth client secret |
| `GOOGLE_CALLBACK_URL` | Google sign-in | OAuth callback URL |
| `WEB_ORIGIN` | Production | Exact frontend origin allowed to submit API writes |
| `NEWS_API_KEY` | Optional | Server-side GNews key |
| `SCHOLAREASE_API_URL` | Production frontend build | Express API origin for Next.js rewrites |
| `PORT` | Optional | Express port; defaults to `3000` |

Never commit `.env` files, API keys, database credentials, or session secrets.

## Admin setup

Run the initial admin setup script:

```bash
node utils/createAdmin.js
```

If it does not already exist, the script creates this local setup account:

```text
Username: admin
Password: admin123
Email: admin@scholarease.com
```

Change the password immediately after setup and never use these default credentials in production.

## Website pages

- Public: `/`, `/about`, `/faq`, `/contact`, `/scholarships`, and `/reviews`
- Student: `/login`, `/signup`, `/dashboard`, `/profile`, `/saved-scholarships`, and `/scholarships/recommended`
- Admin: `/admin/login`, `/admin/dashboard`, `/admin/add-scholarship`, and `/admin/edit-scholarship/[id]`

## API routes

- Public data: `/api/v1/scholarships`, `/api/v1/home`, `/api/v1/news`, `/api/v1/reviews`, `/api/v1/session`
- Student auth and profile: `/api/v1/auth/*`, `/api/v1/users/me/*`
- Student recommendations: `/api/v1/scholarships/recommended`
- Admin auth and scholarship CRUD: `/api/v1/admin/*`

## Server-side pagination

Scholarship browse, recommendations, saved scholarships, admin listings, and
reviews return only the requested database page. Page-number lists accept
`page` and `limit` (`10`, `20`, `50`, or `100`), plus allowlisted `sortBy` and
`sortOrder` values where sorting is supported. Filters and full-text search are
applied in MongoDB before `skip` and `limit`. Responses retain their existing
collection key and include pagination metadata:

```json
{
  "success": true,
  "scholarships": [],
  "pagination": {
    "currentPage": 1,
    "pageSize": 20,
    "totalRecords": 100000,
    "totalPages": 5000,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

The reviews feed uses `_id` keyset pagination through `cursorMode=1`; the
browser requests the next or previous boundary cursor rather than scanning a
deep offset. Page-number screens use offset pagination to preserve direct page
navigation. Scholarship cards request full details only when opened.

Scholarship queries rely on named indexes declared in
[`models/scholarship.js`](./models/scholarship.js). Because Express disables
Mongoose `autoIndex`, create these indexes once against the configured
`MONGO_URL` before starting the updated API:

```bash
npm run db:ensure-indexes -- --dry-run
npm run db:ensure-indexes
```

The API checks that the required scholarship indexes exist at startup and fails
with the missing names if the migration has not been applied. Run index builds
during a low-traffic deployment window for a large existing collection. Saved
scholarship IDs remain embedded in `UserInfo`; their API reads are sliced in
MongoDB, but extremely large per-user saved lists would eventually warrant a
separate relationship collection.

## Production

Set `NODE_ENV=production`, `MONGO_URL`, `SECRET`, and `WEB_ORIGIN` for Express. Configure the OAuth callback with Google and your production frontend origin. Build and start Next.js with its API origin set:

```bash
cd apps/web
npm run build
npm run start
```

Set `SCHOLAREASE_API_URL` to the Express API origin in the frontend build and runtime environment. Use HTTPS and secure cookies in production.

## Validation

Run the frontend checks from `apps/web`:

```bash
npm run lint
npm run build
```

Run the backend pagination and query tests from the repository root:

```bash
npm test
```

Production builds require `SCHOLAREASE_API_URL`. Verify local API/session connectivity and the student/admin workflows after configuring MongoDB.

## License

This project is licensed under the [ISC License](https://opensource.org/license/isc-license-txt).
