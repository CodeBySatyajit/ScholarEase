import type { Metadata } from "next";
import Link from "next/link";
import SaveScholarshipButton from "@/components/SaveScholarshipButton";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Browse Scholarships",
  description:
    "Search and filter scholarship opportunities by education level, state, category, and more.",
};

const filterKeys = [
  "keyword",
  "classLevel",
  "gender",
  "state",
  "category",
  "courseCategory",
  "type",
] as const;

type FilterKey = (typeof filterKeys)[number];
type SearchParams = Record<string, string | string[] | undefined>;

interface Scholarship {
  _id: string;
  title: string;
  type: string;
  Amount: number;
  About: string;
  Eligibility: string;
  Deadline: string;
  Benefits: string;
  Region: string;
  Documents: string;
  ApplyLink: string;
  Gender?: string;
  Category?: string;
  CourseCategory?: string;
  State?: string;
  Education?: string;
  Note?: string;
}

const educationLevels = [
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "Diploma",
  "Graduation",
  "Post Graduation",
];

const states = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const categories = [
  "General",
  "Open",
  "EWS",
  "OBC",
  "OBC-NCL",
  "OBC-CL",
  "SEBC",
  "SC",
  "ST",
  "VJNT",
  "NT-A",
  "NT-B",
  "NT-C",
  "NT-D",
  "SBC",
  "Minority",
  "Other",
  "All",
];

const courseCategories = [
  "Engineering",
  "Medical",
  "Management",
  "Arts",
  "Science",
  "Commerce",
  "Other",
  "All",
];

function getFilters(searchParams: SearchParams): Partial<Record<FilterKey, string>> {
  const filters: Partial<Record<FilterKey, string>> = {};
  for (const key of filterKeys) {
    const value = searchParams[key];
    if (typeof value === "string" && value.trim()) {
      filters[key] = value.trim();
    }
  }
  return filters;
}

function isScholarship(value: unknown): value is Scholarship {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item._id === "string" &&
    typeof item.title === "string" &&
    typeof item.type === "string" &&
    typeof item.Amount === "number" &&
    typeof item.About === "string" &&
    typeof item.Eligibility === "string" &&
    typeof item.Deadline === "string" &&
    typeof item.Benefits === "string" &&
    typeof item.Region === "string" &&
    typeof item.Documents === "string" &&
    typeof item.ApplyLink === "string"
  );
}

function isScholarshipResponse(
  value: unknown,
): value is { scholarships: Scholarship[] } {
  if (typeof value !== "object" || value === null || !("scholarships" in value)) {
    return false;
  }
  return (
    Array.isArray(value.scholarships) &&
    value.scholarships.every(isScholarship)
  );
}

function formatAmount(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatDeadline(deadline: string) {
  const date = new Date(deadline);
  if (Number.isNaN(date.getTime())) {
    return "Not specified";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function getApplicationUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

async function loadScholarships(filters: Partial<Record<FilterKey, string>>) {
  const apiOrigin =
    process.env.SCHOLAREASE_API_URL ??
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");

  if (!apiOrigin) {
    throw new Error("SCHOLAREASE_API_URL is not configured.");
  }

  const query = new URLSearchParams();
  for (const key of filterKeys) {
    const value = filters[key];
    if (value) {
      query.set(key, value);
    }
  }

  const response = await fetch(
    `${apiOrigin.replace(/\/+$/, "")}/api/v1/scholarships?${query}`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(`Scholarship API returned ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (!isScholarshipResponse(payload)) {
    throw new Error("Scholarship API returned an invalid response.");
  }
  return payload.scholarships;
}

function ScholarshipCard({ scholarship }: { scholarship: Scholarship }) {
  const applyUrl = getApplicationUrl(scholarship.ApplyLink);

  return (
    <details className={styles.card}>
      <summary className={styles.cardSummary}>
        <div>
          <span className={styles.type}>{scholarship.type}</span>
          <h2>{scholarship.title}</h2>
        </div>
        <span className={styles.expand} aria-hidden="true">
          +
        </span>
      </summary>
      <div className={styles.cardDetails}>
        <dl className={styles.facts}>
          <div>
            <dt>Scholarship amount</dt>
            <dd>{formatAmount(scholarship.Amount)}</dd>
          </div>
          <div>
            <dt>Application deadline</dt>
            <dd>{formatDeadline(scholarship.Deadline)}</dd>
          </div>
          <div>
            <dt>Region</dt>
            <dd>{scholarship.Region || "Not specified"}</dd>
          </div>
          <div>
            <dt>Education</dt>
            <dd>{scholarship.Education || "Not specified"}</dd>
          </div>
        </dl>
        <p className={styles.about}>{scholarship.About}</p>
        <h3>Eligibility</h3>
        <p>{scholarship.Eligibility}</p>
        <h3>Benefits</h3>
        <p>{scholarship.Benefits}</p>
        <h3>Required documents</h3>
        <p>{scholarship.Documents}</p>
        {scholarship.Note && (
          <>
            <h3>Additional note</h3>
            <p>{scholarship.Note}</p>
          </>
        )}
        {applyUrl ? (
          <a
            className={styles.applyButton}
            href={applyUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Visit application site <span aria-hidden="true">↗</span>
          </a>
        ) : (
          <p className={styles.unavailable}>
            An application link is not available for this scholarship.
          </p>
        )}
        <SaveScholarshipButton
          scholarshipId={scholarship._id}
          title={scholarship.title}
        />
      </div>
    </details>
  );
}

export default async function ScholarshipsPage({
  searchParams,
}: PageProps<"/scholarships">) {
  const filters = getFilters(await searchParams);
  let scholarships: Scholarship[] = [];
  let loadError = false;

  try {
    scholarships = await loadScholarships(filters);
  } catch (error) {
    console.error("Could not load the scholarship browser page.", error);
    loadError = true;
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Find your next opportunity</p>
        <h1>Browse scholarships</h1>
        <p>Search opportunities and narrow them down to match your needs.</p>
      </header>

      <div className={styles.layout}>
        <aside className={styles.filterPanel} aria-labelledby="filter-title">
          <h2 id="filter-title">Filter scholarships</h2>
          <form action="/scholarships" method="get">
            <label className={styles.filterField}>
              <span>Search</span>
              <input
                type="search"
                name="keyword"
                defaultValue={filters.keyword}
                placeholder="Title, eligibility, or keyword"
              />
            </label>

            <label className={styles.filterField}>
              <span>Education level</span>
              <select name="classLevel" defaultValue={filters.classLevel ?? ""}>
                <option value="">All levels</option>
                {educationLevels.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Scholarship type</span>
              <select name="type" defaultValue={filters.type ?? ""}>
                <option value="">All types</option>
                <option value="government">Government</option>
                <option value="private">Private</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Gender</span>
              <select name="gender" defaultValue={filters.gender ?? ""}>
                <option value="">All</option>
                <option value="female">Female</option>
                <option value="both">All genders</option>
              </select>
            </label>

            <label className={styles.filterField}>
              <span>State</span>
              <select name="state" defaultValue={filters.state ?? ""}>
                <option value="">All states and territories</option>
                {states.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Category</span>
              <select name="category" defaultValue={filters.category ?? ""}>
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Course category</span>
              <select
                name="courseCategory"
                defaultValue={filters.courseCategory ?? ""}
              >
                <option value="">All courses</option>
                {courseCategories.map((course) => (
                  <option key={course} value={course}>
                    {course}
                  </option>
                ))}
              </select>
            </label>

            <button className={styles.filterButton} type="submit">
              Apply filters
            </button>
            <Link className={styles.clearButton} href="/scholarships">
              Clear filters
            </Link>
          </form>
        </aside>

        <section className={styles.results} aria-labelledby="results-title">
          <div className={styles.resultsHeader}>
            <div>
              <h2 id="results-title">Scholarship opportunities</h2>
              {!loadError && (
                <p>
                  {scholarships.length}{" "}
                  {scholarships.length === 1 ? "opportunity" : "opportunities"}
                </p>
              )}
            </div>
          </div>

          {loadError ? (
            <div className={styles.message} role="alert">
              <h3>Scholarships are temporarily unavailable</h3>
              <p>
                Please try again later. If you manage this site, confirm that
                the Express API is running and `SCHOLAREASE_API_URL` is set.
              </p>
            </div>
          ) : scholarships.length > 0 ? (
            <div className={styles.cardList}>
              {scholarships.map((scholarship) => (
                <ScholarshipCard
                  key={scholarship._id}
                  scholarship={scholarship}
                />
              ))}
            </div>
          ) : (
            <div className={styles.message}>
              <h3>No scholarships found</h3>
              <p>
                Try changing your search or removing one or more filters.
              </p>
              <Link href="/scholarships">Clear all filters</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
