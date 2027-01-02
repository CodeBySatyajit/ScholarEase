"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiRequest } from "@/lib/api";
import type { SearchHighlight } from "@/lib/searchApi";
import SaveScholarshipButton from "@/components/SaveScholarshipButton";
import styles from "./ScholarshipCard.module.css";

export interface Scholarship {
  _id: string;
  title: string;
  type: string;
  Amount: number;
  Eligibility: string;
  Deadline: string;
  About?: string;
  Benefits?: string;
  Region?: string;
  Documents?: string;
  ApplyLink?: string;
  Gender?: string;
  Category?: string;
  CourseCategory?: string;
  State?: string;
  Education?: string;
  Note?: string;
}

function formatAmount(amount: number) {
  return amount.toLocaleString("en-IN");
}

function formatDeadline(deadline: string) {
  const date = new Date(deadline);
  if (Number.isNaN(date.getTime())) return "Not specified";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function getApplicationUrl(value?: string) {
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

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <article className={styles.detail}>
      <strong>{label}</strong>
      <p>{children || "Not specified"}</p>
    </article>
  );
}

function renderHighlights(highlights: SearchHighlight[] | undefined, path: string, fallback: string) {
  const match = highlights?.find((item) => item.path === path);
  if (!match || !match.texts.length) {
    return fallback;
  }
  return match.texts.map((segment, index) =>
    segment.type === "hit" ? (
      <mark key={`${path}-${index}`} className={styles.searchHit}>
        {segment.value}
      </mark>
    ) : (
      <span key={`${path}-${index}`}>{segment.value}</span>
    ),
  );
}

export default function ScholarshipCard({
  scholarship,
  variant = "browser",
  showSave = true,
  highlights,
}: {
  scholarship: Scholarship;
  variant?: "browser" | "home";
  showSave?: boolean;
  highlights?: SearchHighlight[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [details, setDetails] = useState(scholarship);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const applyUrl = getApplicationUrl(details.ApplyLink);

  useEffect(() => () => requestRef.current?.abort(), []);

  async function loadDetails() {
    if (details.About !== undefined) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoadingDetails(true);
    setDetailsError("");
    try {
      const response = await apiRequest<{ scholarship: Scholarship }>(
        `scholarships/${scholarship._id}`,
        { signal: controller.signal },
      );
      setDetails(response.scholarship);
    } catch (error) {
      if (!controller.signal.aborted) {
        setDetailsError(
          error instanceof Error
            ? error.message
            : "Could not load scholarship details.",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingDetails(false);
      }
    }
  }

  function openDetails() {
    dialogRef.current?.showModal();
    void loadDetails();
  }

  function closeDetails() {
    requestRef.current?.abort();
    requestRef.current = null;
    setLoadingDetails(false);
    dialogRef.current?.close();
  }

  return (
    <>
      <article className={variant === "home" ? styles.homeCard : styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.type}>{scholarship.type}</span>
          <div className={styles.cardBadges}>
            {showSave && (
              <SaveScholarshipButton
                scholarshipId={scholarship._id}
                title={scholarship.title}
              />
            )}
            <span className={styles.trending}>
              <span aria-hidden="true">↗</span> Trending
            </span>
          </div>
        </div>

        <div className={styles.cardInfo}>
          <h2>{renderHighlights(highlights, "title", scholarship.title)}</h2>
          <p>
            <span aria-hidden="true">₹</span> Amount :{" "}
            {formatAmount(scholarship.Amount)}
          </p>
          <p>
            <span aria-hidden="true">◷</span> Deadline :{" "}
            {formatDeadline(scholarship.Deadline)}
          </p>
          <p>
            Eligibility :{" "}
            {scholarship.Eligibility.length > 50
              ? `${scholarship.Eligibility.substring(0, 50)}...`
              : scholarship.Eligibility}
          </p>
          {(() => {
            const snippet = highlights?.find((item) => item.path !== "title");
            if (!snippet || !snippet.texts.length) return null;
            return (
              <p className={styles.snippet}>
                <strong>{snippet.path}:</strong>{" "}
                {snippet.texts.map((seg, idx) =>
                  seg.type === "hit" ? (
                    <mark key={idx} className={styles.searchHit}>
                      {seg.value}
                    </mark>
                  ) : (
                    <span key={idx}>{seg.value}</span>
                  ),
                )}
              </p>
            );
          })()}
        </div>

        <button
          className={styles.applyButton}
          type="button"
          onClick={openDetails}
        >
          Apply Now
        </button>
      </article>

      <dialog
        className={styles.dialog}
        ref={dialogRef}
        aria-labelledby={`scholarship-title-${scholarship._id}`}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeDetails();
          }
        }}
        onClose={() => {
          requestRef.current?.abort();
          requestRef.current = null;
          setLoadingDetails(false);
        }}
      >
        <header className={styles.dialogHeader}>
          <h2 id={`scholarship-title-${scholarship._id}`}>
            {scholarship.title}
          </h2>
          <button
            className={styles.closeButton}
            type="button"
            aria-label="Close scholarship details"
            onClick={closeDetails}
          >
            ×
          </button>
        </header>

        <div className={styles.dialogContent}>
          {loadingDetails ? (
            <p role="status">Loading scholarship details...</p>
          ) : detailsError ? (
            <div role="alert">
              <p>{detailsError}</p>
              <button type="button" onClick={() => void loadDetails()}>
                Try again
              </button>
            </div>
          ) : (
            <div className={styles.dialogFacts}>
              <Detail label="Type">{details.type}</Detail>
              <Detail label="Amount">₹{formatAmount(details.Amount)}</Detail>
              <Detail label="Deadline">
                {formatDeadline(details.Deadline)}
              </Detail>
              <Detail label="Region">{details.Region}</Detail>
              <Detail label="About">{details.About}</Detail>
              <Detail label="Eligibility">{details.Eligibility}</Detail>
              <Detail label="Benefits">{details.Benefits}</Detail>
              <Detail label="Education">{details.Education ?? ""}</Detail>
              <Detail label="Required documents">{details.Documents}</Detail>
              <Detail label="Gender">{details.Gender ?? ""}</Detail>
              <Detail label="Category">{details.Category ?? ""}</Detail>
              <Detail label="Course category">
                {details.CourseCategory ?? ""}
              </Detail>
              <Detail label="State">{details.State ?? ""}</Detail>
              {details.Note && (
                <Detail label="Additional note">{details.Note}</Detail>
              )}
            </div>
          )}
        </div>

        <footer className={styles.dialogActions}>
          <button
            className={styles.confirmButton}
            type="button"
            onClick={() => {
              if (applyUrl) {
                window.open(applyUrl, "_blank", "noopener,noreferrer");
              }
              closeDetails();
            }}
            disabled={!applyUrl || loadingDetails}
          >
            Apply Now
          </button>
          <button
            className={styles.cancelButton}
            type="button"
            onClick={closeDetails}
          >
            Cancel
          </button>
        </footer>
      </dialog>
    </>
  );
}
