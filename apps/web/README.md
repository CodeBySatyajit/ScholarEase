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
- `/about` currently contains the About page hero and mission sections.
- The rest of the original About page has not been migrated yet.
- This frontend does not call the Express backend yet.

Run `npm run lint` and `npm run build` from this directory to check the app.
