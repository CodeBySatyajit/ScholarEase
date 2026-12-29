"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import styles from "./SaveScholarshipButton.module.css";

export default function SaveScholarshipButton({
  scholarshipId,
  title,
}: {
  scholarshipId: string;
  title: string;
}) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const [saving, setSaving] = useState(false);

  async function toggleSaved() {
    setSaving(true);
    setError("");
    setLoginRequired(false);
    try {
      const result = await apiRequest<{ saved: boolean }>(
        `users/me/saved-scholarships/${scholarshipId}`,
        { method: "PUT", body: JSON.stringify({}) },
      );
      setSaved(result.saved);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not update saved scholarships.",
      );
      setLoginRequired(
        requestError instanceof ApiError && requestError.status === 401,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <button type="button" onClick={toggleSaved} disabled={saving}>
        {saving ? "Saving..." : saved ? "Remove saved" : "Save scholarship"}
      </button>
      {error && (
        <p role="status">
          {error} {loginRequired && <Link href="/login">Sign in</Link>}
        </p>
      )}
      <span className={styles.srOnly} aria-live="polite">
        {saved ? `${title} is saved.` : ""}
      </span>
    </div>
  );
}
