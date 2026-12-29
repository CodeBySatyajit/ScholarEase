"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/api";
import styles from "./AuthPanel.module.css";

type AuthMode = "login" | "signup" | "admin";

export default function AuthPanel({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const body = Object.fromEntries(formData.entries());
    const endpoint =
      mode === "admin"
        ? "admin/login"
        : mode === "signup"
          ? "auth/signup"
          : "auth/login";

    try {
      await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      window.dispatchEvent(new Event("scholarease:session-change"));
      router.replace(mode === "admin" ? "/admin/dashboard" : "/dashboard");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to complete sign in.",
      );
      setSubmitting(false);
    }
  }

  const isSignup = mode === "signup";
  const isAdmin = mode === "admin";

  return (
    <main
      className={`${styles.page} ${
        isAdmin
          ? styles.adminPage
          : `${styles.studentPage} ${isSignup ? styles.signupPage : styles.loginPage}`
      }`}
    >
      {!isAdmin && (
        <aside className={styles.visual}>
          <div className={styles.visualText}>
            <h2>
              {isSignup
                ? "Start Your Journey to Success"
                : "Empowering Dreams Through Education"}
            </h2>
            <p>
              {isSignup
                ? "Create your account and unlock access to scholarship opportunities tailored for you."
                : "Join students who have found their path to success through scholarship opportunities."}
            </p>
          </div>
        </aside>
      )}

      <section
        className={`${styles.panel} ${
          isAdmin ? styles.adminPanel : styles.studentPanel
        }`}
        aria-labelledby="auth-title"
      >
        <div className={styles.panelHeader}>
        <div className={styles.mark} aria-hidden="true">
          {isAdmin ? (
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3 4.5 6v5.5c0 4.4 3.2 7.7 7.5 9.5 4.3-1.8 7.5-5.1 7.5-9.5V6L12 3Z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="m9 12 2 2 4-4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="m2 9 10-5 10 5-10 5L2 9Z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M6 11v5c3.5 2.7 8.5 2.7 12 0v-5M22 9v6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
        {isAdmin && <p className={styles.adminBadge}>ADMIN LOGIN</p>}
        {!isAdmin && <p className={styles.eyebrow}>Student portal</p>}
        <h1 id="auth-title">
          {isAdmin
            ? "Admin Portal"
            : isSignup
              ? "Create Account"
              : "Welcome Back"}
        </h1>
        <p className={styles.intro}>
          {isSignup
            ? "Join our scholarship community today"
            : isAdmin
              ? "Sign in to manage scholarship listings."
              : "Sign in to access your scholarship portal"}
        </p>
        </div>

        <form className={styles.form} onSubmit={submit}>
          {isSignup && (
            <div className={styles.nameFields}>
              <label>
                First name
                <input
                  autoComplete="given-name"
                  name="FirstName"
                  required
                  maxLength={100}
                  placeholder="First name"
                />
              </label>
              <label>
                Last name
                <input
                  autoComplete="family-name"
                  name="LastName"
                  required
                  maxLength={100}
                  placeholder="Last name"
                />
              </label>
            </div>
          )}

          <label>
            {isAdmin ? "Username" : "Email address"}
            <input
              autoComplete={isAdmin ? "username" : "email"}
              name={isAdmin ? "username" : "Email"}
              type={isAdmin ? "text" : "email"}
              placeholder={
                isAdmin ? "Enter your username" : "Enter your email"
              }
              required
            />
          </label>

          {isSignup && (
            <label>
              Mobile number
              <input
                autoComplete="tel"
                name="Mobile"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                minLength={10}
                maxLength={10}
                placeholder="10-digit mobile number"
                required
              />
            </label>
          )}

          <label>
            Password
            <input
              autoComplete={isSignup ? "new-password" : "current-password"}
              name={isAdmin ? "password" : "Password"}
              type="password"
              minLength={isSignup ? 6 : undefined}
              placeholder={
                isSignup ? "Create a password" : "Enter your password"
              }
              required
            />
          </label>

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting}>
            {submitting
              ? "Please wait..."
              : isSignup
                ? "Create Account"
                : isAdmin
                  ? "Login"
                  : "Sign In"}
          </button>
        </form>

        {!isAdmin && (
          <>
            <div className={styles.divider}>
              <span>or</span>
            </div>
            <a className={styles.google} href="/auth/google">
              <svg
                className={styles.googleIcon}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A11.94 11.94 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
                />
              </svg>
              Continue with Google
            </a>
            <p className={styles.switch}>
              {isSignup ? "Already have an account?" : "New to ScholarEase?"}{" "}
              <Link href={isSignup ? "/login" : "/signup"}>
                {isSignup ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </>
        )}
        {isAdmin && (
          <p className={styles.switch}>
            <Link href="/">Back to ScholarEase</Link>
          </p>
        )}
      </section>
    </main>
  );
}
