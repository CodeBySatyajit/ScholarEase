"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest, type SessionData } from "@/lib/api";
import styles from "./SiteNav.module.css";

export default function SiteNav() {
  const router = useRouter();
  const [session, setSession] = useState<SessionData | null>(null);
  const [sessionError, setSessionError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      setSessionError("");
      apiRequest<SessionData>("session")
        .then((data) => {
          if (active) {
            setSession(data);
            setSessionError("");
          }
        })
        .catch(() => {
          if (active) setSessionError("Account links are temporarily unavailable.");
        });
    };
    refresh();
    window.addEventListener("scholarease:session-change", refresh);
    return () => {
      active = false;
      window.removeEventListener("scholarease:session-change", refresh);
    };
  }, []);

  async function logout() {
    setLoggingOut(true);
    setSessionError("");
    try {
      await apiRequest<{ success: boolean }>("auth/logout", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setSession({ user: null, admin: null });
      router.push("/");
      router.refresh();
    } catch (error) {
      setSessionError(
        error instanceof Error ? error.message : "Could not log out.",
      );
      setLoggingOut(false);
    }
  }

  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="ScholarEase home">
        <span aria-hidden="true">SE</span>
        ScholarEase
      </Link>
      <nav className={styles.nav} aria-label="Main navigation">
        <Link href="/scholarships">Scholarships</Link>
        <Link href="/reviews">Stories</Link>
        <Link href="/about">About</Link>
        <Link href="/faq">FAQ</Link>
        <Link href="/contact">Contact</Link>
        {session?.user ? (
          <>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/saved-scholarships">Saved</Link>
            <button type="button" onClick={logout} disabled={loggingOut}>
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </>
        ) : session?.admin ? (
          <>
            <Link href="/admin/dashboard">Admin</Link>
            <button type="button" onClick={logout} disabled={loggingOut}>
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </>
        ) : sessionError ? (
          <Link href="/login">Sign in</Link>
        ) : session ? (
          <>
            <Link href="/login">Sign in</Link>
            <Link className={styles.signup} href="/signup">
              Create account
            </Link>
          </>
        ) : (
          <span className={styles.loading} aria-label="Loading account status" />
        )}
      </nav>
      {sessionError && (
        <p className={styles.error} role="status">
          {sessionError}
        </p>
      )}
    </header>
  );
}
