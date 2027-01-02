"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PaginationControls from "@/components/PaginationControls";
import { ApiError, apiRequest } from "@/lib/api";
import type { PaginationInfo } from "@/lib/api";
import type { ScholarshipRecord } from "@/lib/student";
import styles from "./StudentScholarships.module.css";

type ListMode = "saved" | "recommended";

function applicationUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export default function StudentScholarships({ mode }: { mode: ListMode }) {
  const [scholarships, setScholarships] = useState<ScholarshipRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    pageSize: 20,
    totalRecords: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [loadedRequestKey, setLoadedRequestKey] = useState("");
  const [error, setError] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const requestKey = `${mode}:${page}:${pageSize}:${reload}`;
  const loading = loadedRequestKey !== requestKey;
  const visibleError = loading ? "" : error;

  useEffect(() => {
    const endpoint =
      mode === "saved"
        ? "users/me/saved-scholarships"
        : "scholarships/recommended";
    const controller = new AbortController();
    apiRequest<{
      scholarships: ScholarshipRecord[];
      pagination: PaginationInfo;
    }>(`${endpoint}?page=${page}&limit=${pageSize}`, {
      signal: controller.signal,
    })
      .then((response) => {
        setScholarships(response.scholarships);
        setPagination(response.pagination);
        setError("");
        setLoginRequired(false);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load scholarships.",
        );
        setLoginRequired(
          requestError instanceof ApiError && requestError.status === 401,
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedRequestKey(requestKey);
        }
      });
    return () => controller.abort();
  }, [mode, page, pageSize, reload, requestKey]);

  async function toggleSaved(id: string) {
    setError("");
    try {
      await apiRequest(`users/me/saved-scholarships/${id}`, {
        method: "PUT",
        body: JSON.stringify({}),
      });
      if (mode === "saved") {
        setReload((value) => value + 1);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not update your saved scholarships.",
      );
    }
  }

  const title = mode === "saved" ? "Saved scholarships" : "Recommended for you";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Student opportunities</p>
          <h1>{title}</h1>
          <p>
            {mode === "saved"
              ? "Keep the scholarships you are interested in close at hand."
              : "Recommendations use your education, category, location, and gender profile."}
          </p>
        </div>
        <Link href="/scholarships">Browse all scholarships</Link>
      </header>

      {visibleError && (
        <div className={styles.message} role="alert">
          <p>{visibleError}</p>
          {loginRequired && <Link href="/login">Sign in</Link>}
          {mode === "recommended" && !loginRequired && (
            <Link href="/profile">Review your recommendation settings</Link>
          )}
          {!loginRequired && (
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
            >
              Try again
            </button>
          )}
        </div>
      )}

      {loading ? (
        <p className={styles.empty}>Loading scholarships...</p>
      ) : !error && scholarships.length > 0 ? (
        <div className={styles.grid}>
          {scholarships.map((scholarship) => {
            const href = applicationUrl(scholarship.ApplyLink);
            return (
              <article className={styles.card} key={scholarship._id}>
                <div className={styles.cardTop}>
                  <span>{scholarship.type}</span>
                  <button
                    type="button"
                    onClick={() => toggleSaved(scholarship._id)}
                    aria-label={
                      mode === "saved"
                        ? `Remove ${scholarship.title} from saved`
                        : `Save ${scholarship.title}`
                    }
                  >
                    {mode === "saved" ? "Remove" : "Save"}
                  </button>
                </div>
                <h2>{scholarship.title}</h2>
                <dl>
                  <div>
                    <dt>Amount</dt>
                    <dd>₹{Number(scholarship.Amount).toLocaleString("en-IN")}</dd>
                  </div>
                  <div>
                    <dt>Deadline</dt>
                    <dd>
                      {scholarship.Deadline
                        ? new Intl.DateTimeFormat("en-IN", {
                            dateStyle: "medium",
                            timeZone: "UTC",
                          }).format(new Date(scholarship.Deadline))
                        : "Not specified"}
                    </dd>
                  </div>
                </dl>
                {scholarship.Eligibility && <p>{scholarship.Eligibility}</p>}
                <div className={styles.actions}>
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      Visit application site <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <span className={styles.noLink}>Application link unavailable</span>
                  )}
                  {scholarship.About && (
                    <details>
                      <summary>About this scholarship</summary>
                      <p>{scholarship.About}</p>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : !loading && !error ? (
        <div className={styles.empty}>
          <h2>{mode === "saved" ? "No saved scholarships yet" : "No recommendations yet"}</h2>
          <p>
            {mode === "saved"
              ? "Browse scholarships and save opportunities you want to revisit."
              : "Complete your profile and enable recommendations to see matching opportunities."}
          </p>
          <Link href={mode === "saved" ? "/scholarships" : "/profile"}>
            {mode === "saved" ? "Explore scholarships" : "Update profile"}
          </Link>
        </div>
      ) : null}
      {!error && (
        <PaginationControls
          pagination={pagination}
          loading={loading}
          onNavigate={(nextPage, nextPageSize) => {
            setPage(nextPage);
            setPageSize(nextPageSize);
            setPagination((current) => {
              const totalPages = Math.ceil(
                current.totalRecords / nextPageSize,
              );
              return {
                ...current,
                currentPage: nextPage,
                pageSize: nextPageSize,
                totalPages,
                hasNextPage: nextPage < totalPages,
                hasPreviousPage: nextPage > 1,
              };
            });
          }}
        />
      )}
    </main>
  );
}
