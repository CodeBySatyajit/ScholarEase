"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { apiRequest, type SessionData } from "@/lib/api";
import styles from "./page.module.css";

interface Review {
  _id: string;
  scholarship: string;
  Amount: number;
  About: string;
  Discription: string;
  Name: string;
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.all([
      apiRequest<{ reviews: Review[] }>("reviews"),
      apiRequest<SessionData>("session"),
    ])
      .then(([reviewData, session]) => {
        setReviews(reviewData.reviews);
        setIsSignedIn(Boolean(session.user));
      })
      .catch((requestError) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load reviews.",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setNotice("");
    setSubmitting(true);
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    try {
      const result = await apiRequest<{ review: Review }>("reviews", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setReviews((current) => [result.review, ...current]);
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
            {!loading && !error && <p>{reviews.length} stories</p>}
          </div>
        </div>
        {loading ? (
          <p className={styles.empty}>Loading stories...</p>
        ) : reviews.length ? (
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
        ) : (
          <p className={styles.empty}>
            No stories yet. Be the first to share your experience.
          </p>
        )}
      </section>
    </main>
  );
}
