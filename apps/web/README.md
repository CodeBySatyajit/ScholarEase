# ScholarEase Web

This is the new Next.js + React + TypeScript frontend. The existing Express/EJS application remains separate and unchanged while pages are migrated gradually.

## Run the frontend

From this directory:

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The existing Express application uses port `3000`.

## First migration slice

- `/` redirects to `/about`.
- `/about` includes the sections and content from the existing EJS About page.
- `/faq` includes the questions and answers from the existing EJS FAQ page.
- Other EJS pages have not been migrated yet.
- This frontend does not call the Express backend yet.
- In development, the About page's signup and scholarship links point to the Express app on port `3000`. Set `NEXT_PUBLIC_LEGACY_SITE_URL` at build time if the legacy app uses a different origin.

Run `npm run lint` and `npm run build` from this directory to check the app.
