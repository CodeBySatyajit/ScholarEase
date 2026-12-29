"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { ScholarshipRecord } from "@/lib/student";
import styles from "./HomeHighlights.module.css";

interface Review {
  _id: string;
  scholarship: string;
  Amount: number;
  About: string;
  Discription: string;
  Name: string;
}

interface NewsArticle {
  title: string;
  description: string;
  url: string;
  source: string;
  publishedAt: string;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(date);
}

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export default function HomeHighlights() {
  const [scholarships, setScholarships] = useState<ScholarshipRecord[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [scholarshipsError, setScholarshipsError] = useState("");
  const [newsError, setNewsError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ scholarships: ScholarshipRecord[]; reviews: Review[] }>("home")
      .then((response) => {
        if (!active) return;
        setScholarships(response.scholarships);
        setReviews(response.reviews);
      })
      .catch((error) => {
        if (active) {
          setScholarshipsError(
            error instanceof Error ? error.message : "Could not load highlights.",
          );
        }
      });

    apiRequest<{ articles: NewsArticle[] }>("news")
      .then((response) => {
        if (active) setArticles(response.articles);
      })
      .catch((error) => {
        if (active) {
          setNewsError(
            error instanceof Error
              ? error.message
              : "Education news is temporarily unavailable.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className={styles.highlights}>
      <section className={styles.section} aria-labelledby="trending-title">
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>Explore opportunities</p>
            <h2 id="trending-title">Trending scholarships</h2>
            <p>Recently updated opportunities from the scholarship catalog.</p>
          </div>
          <Link href="/scholarships">Browse all</Link>
        </div>
        {scholarshipsError ? (
          <p className={styles.notice} role="status">{scholarshipsError}</p>
        ) : scholarships.length ? (
          <div className={styles.grid}>
            {scholarships.map((item) => (
              <article className={styles.card} key={item._id}>
                <span className={styles.type}>{item.type}</span>
                <h3>{item.title}</h3>
                <p className={styles.amount}>
                  ₹{Number(item.Amount).toLocaleString("en-IN")}
                </p>
                <p className={styles.deadline}>
                  Deadline: {formatDate(item.Deadline)}
                </p>
                <Link href="/scholarships">View details</Link>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.notice}>Loading scholarship highlights...</p>
        )}
      </section>

      <section className={styles.news} aria-labelledby="news-title">
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>Stay informed</p>
            <h2 id="news-title">Latest news and updates</h2>
            <p>Scholarship announcements and education news.</p>
          </div>
        </div>
        {newsError ? (
          <p className={styles.notice} role="status">{newsError}</p>
        ) : articles.length ? (
          <div className={styles.grid}>
            {articles.map((article) => {
              const href = safeUrl(article.url);
              return (
                <article className={styles.newsCard} key={article.url}>
                  <p className={styles.newsMeta}>
                    {article.source} · {formatDate(article.publishedAt)}
                  </p>
                  <h3>{article.title}</h3>
                  <p>{article.description}</p>
                  {href && (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      Read article <span aria-hidden="true">↗</span>
                    </a>
                  )}
                </article>
              );
            })}
          </div>
        ) : !newsError ? (
          <p className={styles.notice}>Loading education news...</p>
        ) : null}
      </section>

      <section className={styles.section} aria-labelledby="stories-title">
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>Community feedback</p>
            <h2 id="stories-title">Student success stories</h2>
            <p>Experiences shared by students in the ScholarEase community.</p>
          </div>
          <Link href="/reviews">Read all stories</Link>
        </div>
        {scholarshipsError ? (
          <p className={styles.notice} role="status">{scholarshipsError}</p>
        ) : reviews.length ? (
          <div className={styles.grid}>
            {reviews.map((review) => (
              <article className={styles.newsCard} key={review._id}>
                <p className={styles.newsMeta}>
                  {review.Name || "Student"} · {review.scholarship}
                </p>
                <h3>
                  ₹{Number(review.Amount || 0).toLocaleString("en-IN")} received
                </h3>
                <p>{review.About}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.notice}>No student stories have been shared yet.</p>
        )}
      </section>
    </div>
  );
}
