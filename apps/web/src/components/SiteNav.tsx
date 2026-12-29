"use client";

import Link from "next/link";
import Image from "next/image";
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
        <Image src="/Assets/logo.jpg" alt="" width={44} height={44} />
        <span>ScholarEase</span>
      </Link>
      <nav className={styles.nav} aria-label="Main navigation">
        <Link href="/">Home</Link>
        <Link href="/scholarships">Scholarship</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/faq">FAQ</Link>
        <Link href="/about">About</Link>
        <form className={styles.search} action="/scholarships" method="get">
          <label className={styles.visuallyHidden} htmlFor="nav-scholarship-search">
            Search scholarships
          </label>
          <span aria-hidden="true">⌕</span>
          <input
            id="nav-scholarship-search"
            type="search"
            name="keyword"
            placeholder="Search scholarships..."
          />
        </form>
        {session?.user ? (
          <>
            <div className={styles.account}>
              <Link href="/dashboard">
                {session.user.FirstName} {session.user.LastName}
              </Link>
              <Link href="/saved-scholarships">Saved</Link>
              <button type="button" onClick={logout} disabled={loggingOut}>
                {loggingOut ? "Signing out..." : "Log out"}
              </button>
            </div>
          </>
        ) : session?.admin ? (
          <>
            <div className={styles.account}>
              <span className={styles.adminName}>{session.admin.username}</span>
              <Link href="/admin/dashboard">Dashboard</Link>
              <button type="button" onClick={logout} disabled={loggingOut}>
                {loggingOut ? "Signing out..." : "Log out"}
              </button>
            </div>
          </>
        ) : sessionError ? (
          <div className={styles.actions}>
            <Link href="/login">Login</Link>
            <Link href="/signup">Sign Up</Link>
            <Link href="/admin/login">Admin</Link>
          </div>
        ) : session ? (
          <div className={styles.actions}>
            <Link href="/login">Login</Link>
            <Link href="/signup">Sign Up</Link>
            <Link href="/admin/login">Admin</Link>
          </div>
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
