# ScholarEase Web

This is the new Next.js + React + TypeScript frontend. The existing Express/EJS application remains separate and unchanged while pages are migrated gradually.

## Run the frontend

From this directory:

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The existing Express application uses port `3000`.

## Migrated pages

- `/` provides a static landing page.
- `/about` includes the sections and content from the existing EJS About page.
- `/faq` includes the questions and answers from the existing EJS FAQ page.
- `/contact` includes the existing contact details and uses email links; there is no message-submission API yet.
- `/scholarships` loads real scholarship records from the public Express endpoint `GET /api/v1/scholarships` and supports keyword and eligibility filters.
- Reviews, authentication, personalized recommendations, and dashboards remain on the existing Express app.
- In development, the About page's signup and scholarship links point to the Express app on port `3000`. Set `NEXT_PUBLIC_LEGACY_SITE_URL` at build time if the legacy app uses a different origin.
- The scholarship page reads `SCHOLAREASE_API_URL` on the server. It defaults to `http://localhost:3000` in development; set it to the Express origin in production if the API is hosted separately.

Run `npm run lint` and `npm run build` from this directory to check the app.
