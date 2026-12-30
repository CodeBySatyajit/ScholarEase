"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/api";
import type { StudentInfo, StudentUser } from "@/lib/student";
import styles from "./page.module.css";

interface DashboardData {
  user: StudentUser;
  userInfo: StudentInfo;
  profileCompletion: number;
  savedScholarshipCount: number;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingCount, setEditingCount] = useState(false);
  const [applicationCount, setApplicationCount] = useState("0");
  const [savingCount, setSavingCount] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    apiRequest<DashboardData>("users/me/dashboard")
      .then((result) => {
        setData(result);
        setApplicationCount(String(result.userInfo.applicationsSubmitted ?? 0));
      })
      .catch((requestError) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load your dashboard.",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  async function saveApplications(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSavingCount(true);
    try {
      const result = await apiRequest<{ applicationsSubmitted: number }>(
        "users/me/applications",
        {
          method: "PATCH",
          body: JSON.stringify({
            applicationsSubmitted: Number(applicationCount),
          }),
        },
      );
      setApplicationCount(String(result.applicationsSubmitted));
      setData((current) =>
        current
          ? {
              ...current,
              userInfo: {
                ...current.userInfo,
                applicationsSubmitted: result.applicationsSubmitted,
              },
            }
          : current,
      );
      setEditingCount(false);
      setNotice("Application count updated.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not update the application count.",
      );
    } finally {
      setSavingCount(false);
    }
  }

  if (loading) {
    return <p className={styles.status}>Loading your dashboard...</p>;
  }
  if (!data) {
    const needsLogin = error && error.toLowerCase().includes("sign in");
    return (
      <main className={styles.page}>
        <section className={styles.message} role="alert">
          <h1>Dashboard unavailable</h1>
          <p>{error}</p>
          {needsLogin && <Link href="/login">Sign in</Link>}
        </section>
      </main>
    );
  }

  const initials = `${data.user.FirstName.charAt(0)}${data.user.LastName.charAt(0)}`.toUpperCase();
  const profileCompletion = Math.min(100, data.profileCompletion);

  return (
    <main className={styles.page}>
      <header className={styles.welcome}>
        <div className={styles.avatar}>{initials}</div>
        <div>
          <p className={styles.eyebrow}>Student dashboard</p>
          <h1>Welcome back, {data.user.FirstName}</h1>
          <p>Here&apos;s an overview of your scholarship journey.</p>
        </div>
      </header>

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

      <section className={styles.stats} aria-label="Your scholarship activity">
        <article className={styles.stat}>
          <span>Saved scholarships</span>
          <strong>{data.savedScholarshipCount}</strong>
          <Link href="/saved-scholarships">View saved</Link>
        </article>
        <article className={styles.stat}>
          <span>Applications submitted</span>
          <strong>{data.userInfo.applicationsSubmitted ?? 0}</strong>
          <button type="button" onClick={() => setEditingCount((value) => !value)}>
            {editingCount ? "Cancel" : "Update count"}
          </button>
        </article>
        <article className={styles.stat}>
          <span>Profile completion</span>
          <strong>{profileCompletion}%</strong>
          <Link href="/profile">Complete profile</Link>
        </article>
      </section>

      {editingCount && (
        <form className={styles.countForm} onSubmit={saveApplications}>
          <label htmlFor="application-count">Applications submitted</label>
          <input
            id="application-count"
            type="number"
            min="0"
            step="1"
            required
            value={applicationCount}
            onChange={(event) => setApplicationCount(event.target.value)}
          />
          <button type="submit" disabled={savingCount}>
            {savingCount ? "Saving..." : "Save count"}
          </button>
        </form>
      )}

      <section className={styles.profile}>
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Your profile</p>
            <h2>Make your recommendations more relevant</h2>
          </div>
          <Link href="/profile">Edit profile</Link>
        </div>
        <div className={styles.progressTrack}>
          <span style={{ width: `${profileCompletion}%` }} />
        </div>
        <p>
          {data.userInfo.educationLevel || "Add your education level"} ·{" "}
          {data.userInfo.city || "Add your city"}
          {data.userInfo.state ? `, ${data.userInfo.state}` : ""}
        </p>
        <div className={styles.quickLinks}>
          <Link href="/scholarships">Browse scholarships</Link>
          <Link href="/scholarships/recommended">
            Personalized recommendations
          </Link>
          <Link href="/reviews">Read student stories</Link>
        </div>
      </section>
    </main>
  );
}
