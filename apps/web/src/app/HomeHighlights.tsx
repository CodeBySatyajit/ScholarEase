"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import ScholarshipCard, {
  type Scholarship,
} from "./scholarships/ScholarshipCard";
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
  image?: string;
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
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [scholarshipsError, setScholarshipsError] = useState("");
  const [newsError, setNewsError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ scholarships: Scholarship[]; reviews: Review[] }>("home")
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
    <>
      <section
        className={styles.trendingSection}
        id="trending-scholarships"
        aria-labelledby="trending-title"
      >
        <header className={styles.sectionHeader}>
          <h2 id="trending-title">Trending Scholarships</h2>
          <p>Most popular scholarships applied by students this month</p>
        </header>
        {scholarshipsError ? (
          <p className={styles.status} role="status">{scholarshipsError}</p>
        ) : scholarships.length ? (
          <div className={styles.scholarshipCarousel}>
            {scholarships.map((scholarship) => (
              <ScholarshipCard
                key={scholarship._id}
                scholarship={scholarship}
                variant="home"
                showSave={false}
              />
            ))}
          </div>
        ) : (
          <p className={styles.status}>Loading trending scholarships...</p>
        )}
      </section>

      <section className={styles.newsSection} aria-labelledby="news-title">
        <div className={styles.newsContent}>
          <h2 id="news-title">Latest News &amp; Updates</h2>
          <p>
            Stay informed about the latest scholarship announcements,
            deadlines, and education news
          </p>
          {newsError ? (
            <p className={styles.status} role="status">{newsError}</p>
          ) : articles.length ? (
            <div className={styles.newsCarousel}>
              {articles.map((article) => {
                const href = safeUrl(article.url);
                const image = article.image ? safeUrl(article.image) : undefined;
                return (
                  <article className={styles.newsCard} key={article.url}>
                    <div className={styles.newsImageFrame}>
                      {image ? (
                        <Image
                          className={styles.newsImage}
                          src={image}
                          alt=""
                          fill
                          sizes="(max-width: 700px) 85vw, 320px"
                          unoptimized
                        />
                      ) : (
                        <span className={styles.imagePlaceholder} aria-hidden="true">
                          ScholarEase News
                        </span>
                      )}
                      <span className={styles.latestBadge}>Latest</span>
                    </div>
                    <div className={styles.newsInfo}>
                      <h3>{article.title}</h3>
                      <p className={styles.newsDescription}>
                        {article.description || "Read the full article for more details."}
                      </p>
                      <p className={styles.newsSource}>
                        <strong>Source:</strong> {article.source}
                      </p>
                      <p className={styles.newsDate}>
                        Date: {formatDate(article.publishedAt)}
                      </p>
                      {href && (
                        <a
                          className={styles.readMore}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Read More
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className={styles.status}>Loading latest news and updates...</p>
          )}
        </div>
      </section>

      <section className={styles.successSection} aria-labelledby="success-title">
        <header className={styles.successHeader}>
          <p className={styles.successTag}>✔ Success Stories</p>
          <h2 id="success-title">Students Who Secured Scholarships</h2>
          <p>
            Real stories from students whose lives were transformed by
            scholarships
          </p>
        </header>
        {scholarshipsError ? (
          <p className={styles.status} role="status">{scholarshipsError}</p>
        ) : reviews.length ? (
          <div className={styles.successGrid}>
            {reviews.map((review) => (
              <article className={styles.successCard} key={review._id}>
                <header className={styles.reviewHeader}>
                  <div className={styles.reviewerInfo}>
                    <span className={styles.reviewerAvatar} aria-hidden="true">
                      {review.Name?.charAt(0).toUpperCase() || "?"}
                    </span>
                    <div className={styles.reviewerDetails}>
                      <h3>{review.Name || "Anonymous"}</h3>
                      <p>{review.scholarship}</p>
                    </div>
                  </div>
                  <div className={styles.reviewAmount}>
                    <span>Amount</span>
                    <strong>
                      ₹{Number(review.Amount || 0).toLocaleString("en-IN")}
                    </strong>
                  </div>
                </header>
                <div className={styles.reviewBody}>
                  <p className={styles.reviewSummary}>
                    <strong>{review.About || "No summary provided"}</strong>
                  </p>
                  <p className={styles.reviewText}>
                    {review.Discription || "No description provided"}
                  </p>
                </div>
                <footer className={styles.reviewFooter}>Recently shared</footer>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.status}>
            No reviews yet. Be the first to share your experience!
          </p>
        )}
        <div className={styles.shareBox}>
          <p>Want to share your success story?</p>
          <Link className={styles.shareButton} href="/reviews">
            Submit Your Story
          </Link>
        </div>
      </section>
    </>
  );
}
