"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import CursorPaginationControls from "@/components/CursorPaginationControls";
import { apiRequest, type PaginationInfo, type SessionData } from "@/lib/api";
import styles from "./page.module.css";

interface Review {
  _id: string;
  scholarship: string;
  Amount: number;
  About: string;
  Discription: string;
  Name: string;
}

interface CursorRequest {
  cursor?: string;
  direction: "next" | "previous";
}

const emptyPagination: PaginationInfo = {
  currentPage: 1,
  pageSize: 20,
  totalRecords: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [pagination, setPagination] = useState(emptyPagination);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [cursorRequest, setCursorRequest] = useState<CursorRequest>({
    direction: "next",
  });
  const [reload, setReload] = useState(0);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [loadedReviewRequest, setLoadedReviewRequest] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const requestKey = `${page}:${pageSize}:${cursorRequest.direction}:${cursorRequest.cursor ?? ""}:${reload}`;
  const loading = loadedReviewRequest !== requestKey;
  const visibleLoadError = loading ? "" : loadError;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<SessionData>("session", { signal: controller.signal })
      .then((session) => setIsSignedIn(Boolean(session.user)))
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to verify your sign-in status.",
          );
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      cursorMode: "1",
      page: String(page),
      limit: String(pageSize),
      direction: cursorRequest.direction,
    });
    if (cursorRequest.cursor) query.set("cursor", cursorRequest.cursor);
    apiRequest<{
      reviews: Review[];
      pagination: PaginationInfo;
    }>(`reviews?${query.toString()}`, {
      signal: controller.signal,
    })
      .then((response) => {
        setReviews(response.reviews);
        setPagination(response.pagination);
        setLoadError("");
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setLoadError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load student stories.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedReviewRequest(requestKey);
        }
      });
    return () => controller.abort();
  }, [page, pageSize, cursorRequest, reload, requestKey]);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setNotice("");
    setSubmitting(true);
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    try {
      await apiRequest<{ review: Review }>("reviews", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setPage(1);
      setCursorRequest({ direction: "next" });
      setReload((current) => current + 1);
      form.reset();
      setNotice("Thank you. Your story has been submitted.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to submit your story.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Community feedback</p>
        <h1>Student stories</h1>
        <p>
          Read about scholarship experiences and share advice with other
          students.
        </p>
      </header>

      <section className={styles.formPanel} aria-labelledby="share-title">
        <div>
          <h2 id="share-title">Share your experience</h2>
          <p>Help other students by sharing your scholarship experience.</p>
        </div>
        {isSignedIn ? (
          <form className={styles.form} onSubmit={submitReview}>
            <label>
              Scholarship name
              <input name="scholarship" required maxLength={150} />
            </label>
            <div className={styles.formRow}>
              <label>
                Amount received (₹)
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Your name
                <input name="name" required maxLength={100} />
              </label>
            </div>
            <label>
              Brief summary
              <textarea name="about" required maxLength={200} rows={2} />
            </label>
            <label>
              Detailed review
              <textarea name="description" required maxLength={5000} rows={5} />
            </label>
            <button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit story"}
            </button>
          </form>
        ) : (
          <p className={styles.signin}>
            <Link href="/login">Sign in</Link> to share your story.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={styles.success} role="status">
            {notice}
          </p>
        )}
      </section>

      <section className={styles.list} aria-labelledby="reviews-title">
        <div className={styles.listHeader}>
          <div>
            <h2 id="reviews-title">Recent stories</h2>
            {!loading && !visibleLoadError && (
              <p>{pagination.totalRecords} stories</p>
            )}
          </div>
        </div>
        {visibleLoadError && (
          <div className={styles.error} role="alert">
            <p>{visibleLoadError}</p>
            <button
              className={styles.retryButton}
              type="button"
              onClick={() => setReload((current) => current + 1)}
            >
              Try again
            </button>
          </div>
        )}
        {loading ? (
          <p className={styles.empty} role="status">
            Loading stories...
          </p>
        ) : !visibleLoadError && reviews.length ? (
          <div className={styles.grid}>
            {reviews.map((review) => (
              <article className={styles.review} key={review._id}>
                <div className={styles.reviewTop}>
                  <div className={styles.avatar} aria-hidden="true">
                    {review.Name?.charAt(0).toUpperCase() || "S"}
                  </div>
                  <div>
                    <h3>{review.Name || "Student"}</h3>
                    <p>{review.scholarship}</p>
                  </div>
                  <strong>
                    ₹{Number(review.Amount || 0).toLocaleString("en-IN")}
                  </strong>
                </div>
                <p className={styles.summary}>{review.About}</p>
                <p className={styles.description}>{review.Discription}</p>
              </article>
            ))}
          </div>
        ) : !visibleLoadError ? (
          <p className={styles.empty}>
            No stories yet. Be the first to share your experience.
          </p>
        ) : null}
        {!visibleLoadError && (
          <CursorPaginationControls
            pagination={pagination}
            loading={loading}
            onNavigate={(direction, nextPageSize) => {
              if (nextPageSize !== pageSize) {
                setPage(1);
                setPageSize(nextPageSize);
                setCursorRequest({ direction: "next" });
                setPagination((current) => {
                  const totalPages = Math.ceil(
                    current.totalRecords / nextPageSize,
                  );
                  return {
                    ...current,
                    currentPage: 1,
                    pageSize: nextPageSize,
                    totalPages,
                    hasNextPage: totalPages > 1,
                    hasPreviousPage: false,
                    nextCursor: undefined,
                    previousCursor: undefined,
                  };
                });
                return;
              }

              const cursor = direction === "next"
                ? pagination.nextCursor
                : pagination.previousCursor;
              if (!cursor) return;
              const nextPage = direction === "next"
                ? page + 1
                : Math.max(1, page - 1);
              setPage(nextPage);
              setCursorRequest({ cursor, direction });
              setPagination((current) => {
                const totalPages = Math.ceil(
                  current.totalRecords / current.pageSize,
                );
                return {
                  ...current,
                  currentPage: nextPage,
                  totalPages,
                  hasNextPage: nextPage < totalPages,
                  hasPreviousPage: nextPage > 1,
                  nextCursor: undefined,
                  previousCursor: undefined,
                };
              });
            }}
          />
        )}
      </section>
    </main>
  );
}
