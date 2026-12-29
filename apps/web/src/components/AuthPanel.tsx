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
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="auth-title">
        <div className={styles.mark} aria-hidden="true">
          {isAdmin ? "AD" : "SE"}
        </div>
        <p className={styles.eyebrow}>
          {isAdmin ? "ScholarEase administration" : "Student portal"}
        </p>
        <h1 id="auth-title">
          {isAdmin
            ? "Admin sign in"
            : isSignup
              ? "Create your account"
              : "Welcome back"}
        </h1>
        <p className={styles.intro}>
          {isSignup
            ? "Join ScholarEase and start exploring opportunities."
            : isAdmin
              ? "Sign in to manage scholarship listings."
              : "Sign in to continue your scholarship journey."}
        </p>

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
                />
              </label>
              <label>
                Last name
                <input
                  autoComplete="family-name"
                  name="LastName"
                  required
                  maxLength={100}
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
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        {!isAdmin && (
          <>
            <div className={styles.divider}>
              <span>or</span>
            </div>
            <a className={styles.google} href="/auth/google">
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
