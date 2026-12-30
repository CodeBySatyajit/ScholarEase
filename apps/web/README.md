# ScholarEase Web

This is the Next.js + React + TypeScript frontend. Express remains the application server, database, and session authority; the Next.js pages use same-origin rewrites to its JSON APIs and OAuth routes.

## Run the frontend

From this directory:

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The existing Express application uses port `3000`.

## Pages

- Public: `/`, `/about`, `/faq`, `/contact`, `/scholarships`, and `/reviews`.
- Student: `/login`, `/signup`, `/dashboard`, `/profile`, `/saved-scholarships`, and `/scholarships/recommended`.
- Admin: `/admin/login`, `/admin/dashboard`, `/admin/add-scholarship`, and `/admin/edit-scholarship/[id]`.
- The home page loads scholarship and student-story highlights from Express and requests education news through a server-side GNews integration. The API key is not sent to the browser.
- Contact uses email links; there is no message-submission API.

## Local configuration

Run Express from the repository root on port `3000`, then run this frontend on port `3001`. Configure the root `.env` with:

```env
WEB_ORIGIN=http://localhost:3001
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback
NEWS_API_KEY=your-gnews-api-key
```

In non-production environments, Express accepts browser writes from `http://localhost:3001` when `WEB_ORIGIN` is unset. Set `WEB_ORIGIN` explicitly to the exact public frontend origin in production; requests from other origins are rejected.

Set `SCHOLAREASE_API_URL` in the frontend environment when Express is not at `http://localhost:3000`; production builds require it and use it to create the API and OAuth rewrites. In production, set it to the Express API origin and set `WEB_ORIGIN` and `GOOGLE_CALLBACK_URL` to the public frontend origin. The Next.js rewrites preserve the browser session cookie for API and Google OAuth requests.

`NEWS_API_KEY` is optional; without it, the home page shows an explicit news-unavailable message.

Run `npm run lint` and `npm run build` from this directory to check the app.
