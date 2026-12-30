# ScholarEase

<p align="center">
  <img src="public/Assets/logo.jpg" alt="ScholarEase logo" width="120">
</p>

<p align="center">
  A full-stack scholarship discovery platform that helps students find, filter, save, and apply for education opportunities.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/EJS-Templates-B4CA65?logo=ejs&logoColor=black" alt="EJS">
  <img src="https://img.shields.io/badge/License-ISC-blue" alt="ISC License">
</p>

## Overview

**ScholarEase** centralizes scholarship information for students across education levels, from Class 1 through post-graduation. The platform combines searchable scholarship listings with profile-based recommendations, saved opportunities, application tracking, success stories, and an administrative management panel.

## Key Features

### Student Experience

- Search scholarships using keywords
- Filter opportunities by education level, gender, state, category, course, and scholarship type
- View eligibility, benefits, documents, deadlines, amounts, regions, and application links
- Sign up and log in with email and password or Google OAuth
- Create and update a detailed student profile
- Save scholarships and manage a personal saved-list
- Track the number of applications submitted
- Enable profile-based scholarship recommendations
- Read success stories and submit reviews
- View educational news through the GNews API

### Profile-Based Recommendations

When enabled, the recommendation engine compares a student's profile with scholarship data and matches on:

- Education level
- Category
- State
- Gender
- Available scholarship values such as "All" or `null`

Matching results are sorted by deadline, with the nearest deadline shown first.

### Admin Experience

- Secure separate admin login
- Dashboard for scholarship management
- Add, edit, and delete scholarship records
- Manage scholarship details and eligibility attributes

## Current Technology Stack

| Area | Technology |
| --- | --- |
| Runtime | Node.js |
| Web framework | Express 5 |
| Database | MongoDB |
| ODM | Mongoose |
| Templates | EJS and EJS-Mate |
| Authentication | Passport.js, Passport Local, Passport Google OAuth 2.0 |
| Password security | bcrypt |
| Sessions | express-session and connect-mongo |
| Validation | Joi |
| Frontend | Next.js, React, TypeScript, HTML, CSS, JavaScript, Bootstrap |
| News data | GNews API |

The existing Express application still serves the EJS interface and remains the data and session authority. The separate **Next.js + TypeScript frontend** in [`apps/web`](./apps/web/README.md) now includes the public, student, and admin pages, backed by same-origin Express JSON APIs. The EJS interface remains available while the Next.js frontend is used on port `3001`; Redis/BullMQ, scraping, and AI workers remain future work. See the [ScholarEase technology stack and upgrade guide](./docs/TECH_STACK.md) for the target architecture and incremental migration plan.

## Project Structure

```text
.
├── app.js                  # Application entry point and middleware setup
├── config/
│   └── passport.js         # Local and Google Passport strategies
├── controllers/            # Route handlers and application logic
├── middleware/             # Authentication middleware
├── models/                 # Mongoose models
├── public/
│   ├── Assets/             # Images and logo assets
│   ├── css/               # Application styles
│   └── js/                # Browser-side JavaScript
├── routes/                 # Express route definitions
├── utils/                  # Shared helpers and admin setup script
├── views/
│   ├── admin/              # Admin pages
│   ├── general/            # About, contact, and FAQ pages
│   ├── includes/           # Shared navbar, sidebar, topbar, and footer
│   ├── layouts/            # EJS layouts
│   ├── scholarships/       # Home and scholarship views
│   └── users/              # Login, signup, dashboard, and profile views
├── package.json
└── schema.js               # Joi signup validation
```

## Prerequisites

- Node.js 20 or newer
- npm
- MongoDB, either:
  - A local MongoDB instance, or
  - A MongoDB Atlas cluster
- Google OAuth credentials for Google login
- A GNews API key for the education news section

## Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/CodeBySatyajit/Scholarship.git
   cd Scholarship
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a `.env` file in the project root:

   ```env
   MONGO_URL=mongodb://127.0.0.1:27017/ScholarEase
   SECRET=replace-with-a-long-random-session-secret

   GOOGLE_CLIENT_ID=your-google-client-id
   GOOGLE_CLIENT_SECRET=your-google-client-secret
   GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback
   WEB_ORIGIN=http://localhost:3001

   NEWS_API_KEY=your-gnews-api-key
   ```

4. Start the Express API and wait for the MongoDB connection:

   ```bash
   node app.js
   ```

   The API starts only after MongoDB connects. If Atlas rejects the connection, allow your current IP in the cluster's Network Access settings and retry; do not disable TLS certificate verification.

5. In a second terminal, start the Next.js website:

   ```bash
   cd apps/web
   npm install
   npm run dev
   ```

   Open:

   ```text
   http://localhost:3001
   ```

   See [`apps/web/README.md`](./apps/web/README.md) for the migrated routes and production configuration.

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGO_URL` | Yes | MongoDB connection string used by Mongoose and the session store |
| `SECRET` | Yes | Encrypts and signs session data |
| `GOOGLE_CLIENT_ID` | For Google login | Google OAuth application client ID |
| `GOOGLE_CLIENT_SECRET` | For Google login | Google OAuth application client secret |
| `GOOGLE_CALLBACK_URL` | For Google login | OAuth callback URL |
| `WEB_ORIGIN` | For Next.js writes | Exact public origin allowed to submit authenticated or mutating API requests |
| `NEWS_API_KEY` | Optional | GNews API key for the latest-news section |
| `SCHOLAREASE_API_URL` | Next.js frontend | Express API origin; defaults to `http://localhost:3000` in development |

For production, use a strong, unique `SECRET`, restrict OAuth origins and callback URLs, and never commit the `.env` file.

## Google OAuth Setup

1. Create or select a project in Google Cloud Console.
2. Configure the OAuth consent screen.
3. Create a **Web application** OAuth 2.0 client.
4. Add `http://localhost:3001/auth/google/callback` as an authorized redirect URI when using the Next.js frontend locally.
5. Add the client ID and secret to `.env`.

Use the production callback URL instead when deploying the application.

## Create an Admin Account

The repository includes a setup script that creates a default admin account:

```bash
node utils/createAdmin.js
```

Default credentials created by the script:

```text
Username: admin
Password: admin123
Email: admin@scholarease.com
```

> **Security:** Change these credentials immediately after the first login and do not use the default password in production. The script is intended for initial setup only.

## Main Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Home page and trending scholarships |
| `/scholarships` | Public | Browse and filter scholarships |
| `/api/v1/scholarships` | Public | JSON scholarship listings and filters for the Next.js frontend |
| `/api/v1/home` | Public | Scholarship and student-story highlights for the Next.js home page |
| `/api/v1/news` | Public | Education news from GNews; the API key remains on the server |
| `/scholarships/recommended` | Logged-in user | Profile-based recommendations |
| `/signup` | Public | Create a student account |
| `/login` | Public | Student login |
| `/dashboard` | Logged-in user | Student dashboard |
| `/profile` | Logged-in user | Update personal and education information |
| `/saved-scholarships` | Logged-in user | View saved scholarships |
| `/reviews` | Public / logged-in user | Read stories publicly; submit a story while signed in |
| `/admin/login` | Public | Administrator login |
| `/admin/dashboard` | Administrator | Manage scholarships |
| `/about` | Public | About ScholarEase |
| `/contact` | Public | Contact page |
| `/faq` | Public | Frequently asked questions |

## Running in Production

Set `NODE_ENV=production` and provide secure environment variables:

```bash
NODE_ENV=production node app.js
```

The application listens on port `3000` by default. Before deployment, configure MongoDB access, Google OAuth callback URLs, session security, HTTPS, and the GNews API key.

## Testing

This project does not currently define an automated test script. `npm test` is not configured, and manual testing should cover:

- Local and Google OAuth registration/login
- Scholarship search and all filters
- Profile updates and recommendation matching
- Bookmarking and application-count updates
- Admin authentication and CRUD operations
- Session persistence and logout behavior

## Contributing

Contributions are welcome:

1. Fork the repository.
2. Create a focused feature branch.
3. Make and test your changes.
4. Open a pull request with a clear description and relevant screenshots.

Please avoid committing `.env` files, database credentials, API keys, or `node_modules`.

## Author

**Satyajit Gaikwad**

- GitHub: [@CodeBySatyajit](https://github.com/CodeBySatyajit)
- Repository: [CodeBySatyajit/Scholarship](https://github.com/CodeBySatyajit/Scholarship)

## License

This project is licensed under the [ISC License](https://opensource.org/license/isc-license-txt).
