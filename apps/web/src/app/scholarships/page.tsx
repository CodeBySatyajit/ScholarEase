import type { Metadata } from "next";
import Link from "next/link";
import PaginationControls from "@/components/PaginationControls";
import RetryButton from "@/components/RetryButton";
import type { PaginationInfo } from "@/lib/api";
import ScholarshipCard, { type Scholarship } from "./ScholarshipCard";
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
const pageSizeOptions = [10, 20, 50, 100];
const sortFields = ["updatedAt", "Deadline", "Amount", "title"] as const;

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
  "Arts",
  "Commerce",
  "Science",
  "Law",
  "Management",
  "IT",
  "Agriculture",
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

function getStringParam(searchParams: SearchParams, key: string, fallback: string) {
  const value = searchParams[key];
  return typeof value === "string" ? value : fallback;
}

function getRequestedPage(searchParams: SearchParams) {
  const value = searchParams.page;
  if (typeof value !== "string") return 1;

  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function getPageSize(searchParams: SearchParams) {
  const value = Number(getStringParam(searchParams, "limit", "20"));
  return pageSizeOptions.includes(value) ? value : 20;
}

function getSortParams(searchParams: SearchParams) {
  const requestedSort = getStringParam(searchParams, "sortBy", "updatedAt");
  return {
    sortBy: sortFields.includes(requestedSort as (typeof sortFields)[number])
      ? requestedSort
      : "updatedAt",
    sortOrder: getStringParam(searchParams, "sortOrder", "desc") === "asc"
      ? "asc"
      : "desc",
  };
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
    typeof item.Deadline === "string" &&
    typeof item.Eligibility === "string"
  );
}

function isPaginationInfo(value: unknown): value is PaginationInfo {
  if (typeof value !== "object" || value === null) return false;
  const pagination = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(pagination.currentPage) &&
    Number.isSafeInteger(pagination.pageSize) &&
    Number.isSafeInteger(pagination.totalRecords) &&
    Number.isSafeInteger(pagination.totalPages) &&
    typeof pagination.hasNextPage === "boolean" &&
    typeof pagination.hasPreviousPage === "boolean"
  );
}

function isScholarshipResponse(
  value: unknown,
): value is { scholarships: Scholarship[]; pagination: PaginationInfo } {
  if (
    typeof value !== "object" ||
    value === null ||
    !("success" in value) ||
    value.success !== true ||
    !("scholarships" in value) ||
    !("pagination" in value)
  ) {
    return false;
  }
  return (
    Array.isArray(value.scholarships) &&
    value.scholarships.every(isScholarship) &&
    isPaginationInfo(value.pagination)
  );
}

async function loadScholarships(
  filters: Partial<Record<FilterKey, string>>,
  page: number,
  pageSize: number,
  sortBy: string,
  sortOrder: string,
) {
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
  query.set("page", String(page));
  query.set("limit", String(pageSize));
  query.set("sortBy", sortBy);
  query.set("sortOrder", sortOrder);

  const response = await fetch(
    `${apiOrigin.replace(/\/+$/, "")}/api/v1/scholarships?${query.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    const payload: unknown = await response.json();
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : `Scholarship API returned ${response.status}.`;
    throw new Error(message);
  }

  const payload: unknown = await response.json();
  if (!isScholarshipResponse(payload)) {
    throw new Error("Scholarship API returned an invalid response.");
  }
  return payload;
}

export default async function ScholarshipsPage({
  searchParams,
}: PageProps<"/scholarships">) {
  const params = await searchParams;
  const filters = getFilters(params);
  const requestedPage = getRequestedPage(params);
  const pageSize = getPageSize(params);
  const { sortBy, sortOrder } = getSortParams(params);
  let pageData: { scholarships: Scholarship[]; pagination: PaginationInfo } | null =
    null;
  let loadError = false;
  let loadErrorMessage = "";

  try {
    pageData = await loadScholarships(
      filters,
      requestedPage,
      pageSize,
      sortBy,
      sortOrder,
    );
  } catch (error) {
    console.error("Could not load the scholarship browser page.", error);
    loadErrorMessage =
      error instanceof Error ? error.message : "Unable to load scholarships.";
    loadError = true;
  }

  const scholarships = pageData?.scholarships ?? [];
  const pagination = pageData?.pagination ?? {
    currentPage: 1,
    pageSize,
    totalRecords: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  };
  const queryParams: Record<string, string> = {};
  for (const key of filterKeys) {
    const value = filters[key];
    if (value) queryParams[key] = value;
  }
  queryParams.sortBy = sortBy;
  queryParams.sortOrder = sortOrder;

  return (
    <main className={styles.page}>
      <h1 className={styles.visuallyHidden}>Browse scholarships</h1>
      <div className={styles.layout}>
        <aside className={styles.filterPanel} aria-labelledby="filter-title">
          <h2 id="filter-title">Filter</h2>
          <form action="/scholarships" method="get">
            <input type="hidden" name="limit" value={pageSize} />
            <label className={styles.filterField}>
              <span>Search scholarships</span>
              <input
                name="keyword"
                type="search"
                maxLength={200}
                defaultValue={filters.keyword ?? ""}
                placeholder="Title, eligibility, benefits..."
              />
            </label>

            <label className={styles.filterField}>
              <span>Education level</span>
              <select name="classLevel" defaultValue={filters.classLevel ?? ""}>
                <option value="">All</option>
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
                <option value="">All</option>
                <option value="Government">Government</option>
                <option value="Private">Private</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Gender</span>
              <select name="gender" defaultValue={filters.gender ?? ""}>
                <option value="">All</option>
                <option value="Female">Female</option>
                <option value="Both">General</option>
              </select>
            </label>

            <label className={styles.filterField}>
              <span>State</span>
              <select name="state" defaultValue={filters.state ?? ""}>
                <option value="">All</option>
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
                <option value="">All</option>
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
                <option value="">All</option>
                {courseCategories.map((course) => (
                  <option key={course} value={course}>
                    {course}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Sort by</span>
              <select name="sortBy" defaultValue={sortBy}>
                <option value="updatedAt">Recently updated</option>
                <option value="Deadline">Deadline</option>
                <option value="Amount">Amount</option>
                <option value="title">Title</option>
              </select>
            </label>

            <label className={styles.filterField}>
              <span>Sort order</span>
              <select name="sortOrder" defaultValue={sortOrder}>
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </label>

            <button className={styles.filterButton} type="submit">
              Apply Filters
            </button>
            <Link className={styles.clearButton} href="/scholarships">
              Clear Filters
            </Link>
          </form>
        </aside>

        <section className={styles.results} aria-labelledby="results-title">
          <header className={styles.resultsHeader}>
            <div>
              <h2 id="results-title">Scholarship opportunities</h2>
            </div>
          </header>

          {loadError ? (
            <div className={styles.message} role="alert">
              <h3>Scholarships are temporarily unavailable</h3>
              <p>
                {loadErrorMessage ||
                  "Please try again later. If you manage this site, confirm that the Express API is running and SCHOLAREASE_API_URL is set."}
              </p>
              <RetryButton className={styles.retryButton}>
                Try again
              </RetryButton>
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

          {!loadError && (
            <PaginationControls
              pagination={pagination}
              basePath="/scholarships"
              queryParams={queryParams}
            />
          )}
        </section>
      </div>
    </main>
  );
}
