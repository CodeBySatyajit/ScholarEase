"use client";

import { useRef } from "react";
import type { ReactNode } from "react";
import SaveScholarshipButton from "@/components/SaveScholarshipButton";
import styles from "./ScholarshipCard.module.css";

export interface Scholarship {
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

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <article className={styles.detail}>
      <strong>{label}</strong>
      <p>{children || "Not specified"}</p>
    </article>
  );
}

export default function ScholarshipCard({
  scholarship,
  variant = "browser",
  showSave = true,
}: {
  scholarship: Scholarship;
  variant?: "browser" | "home";
  showSave?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const applyUrl = getApplicationUrl(scholarship.ApplyLink);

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
          <h2>{scholarship.title}</h2>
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
        </div>

        <button
          className={styles.applyButton}
          type="button"
          onClick={() => dialogRef.current?.showModal()}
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
            dialogRef.current?.close();
          }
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
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </header>

        <div className={styles.dialogContent}>
          <div className={styles.dialogFacts}>
            <Detail label="Type">{scholarship.type}</Detail>
            <Detail label="Amount">₹{formatAmount(scholarship.Amount)}</Detail>
            <Detail label="Deadline">{formatDeadline(scholarship.Deadline)}</Detail>
            <Detail label="Region">{scholarship.Region}</Detail>
            <Detail label="About">{scholarship.About}</Detail>
            <Detail label="Eligibility">{scholarship.Eligibility}</Detail>
            <Detail label="Benefits">{scholarship.Benefits}</Detail>
            <Detail label="Education">{scholarship.Education ?? ""}</Detail>
            <Detail label="Required documents">{scholarship.Documents}</Detail>
            <Detail label="Gender">{scholarship.Gender ?? ""}</Detail>
            <Detail label="Category">{scholarship.Category ?? ""}</Detail>
            <Detail label="Course category">
              {scholarship.CourseCategory ?? ""}
            </Detail>
            <Detail label="State">{scholarship.State ?? ""}</Detail>
            {scholarship.Note && (
              <Detail label="Additional note">{scholarship.Note}</Detail>
            )}
          </div>
        </div>

        <footer className={styles.dialogActions}>
          <button
            className={styles.confirmButton}
            type="button"
            onClick={() => {
              if (applyUrl) {
                window.open(applyUrl, "_blank", "noopener,noreferrer");
              }
              dialogRef.current?.close();
            }}
            disabled={!applyUrl}
          >
            Apply Now
          </button>
          <button
            className={styles.cancelButton}
            type="button"
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </button>
        </footer>
      </dialog>
    </>
  );
}
