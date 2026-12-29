"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/api";
import type { StudentEducation, StudentInfo, StudentUser } from "@/lib/student";
import styles from "./page.module.css";

interface ProfileForm {
  FirstName: string;
  LastName: string;
  Email: string;
  Mobile: string;
  dateOfBirth: string;
  gender: string;
  educationLevel: string;
  state: string;
  city: string;
  education: Required<StudentEducation>;
  enableAIRecommendation: boolean;
}

interface ProfileResponse {
  user: StudentUser;
  userInfo: StudentInfo;
}

const emptyEducation: Required<StudentEducation> = {
  class: "",
  stream: "",
  board: "",
  institution: "",
  passingYear: "",
  percentage: "",
  academicStatus: "",
  category: "",
  incomeRange: "",
};

const classLevels = [
  "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6",
  "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12",
  "Diploma", "Graduation", "Post Graduation",
];
const categories = [
  "General", "Open", "EWS", "OBC", "OBC-NCL", "OBC-CL", "SEBC", "SC",
  "ST", "VJNT", "NT-A", "NT-B", "NT-C", "NT-D", "SBC", "Minority", "Other",
];

function toFormData({ user, userInfo }: ProfileResponse): ProfileForm {
  return {
    FirstName: user.FirstName,
    LastName: user.LastName,
    Email: user.Email,
    Mobile: user.Mobile === null ? "" : String(user.Mobile),
    dateOfBirth: userInfo.dateOfBirth
      ? new Date(userInfo.dateOfBirth).toISOString().slice(0, 10)
      : "",
    gender: userInfo.gender ?? "",
    educationLevel: userInfo.educationLevel ?? "",
    state: userInfo.state ?? "",
    city: userInfo.city ?? "",
    education: { ...emptyEducation, ...userInfo.education },
    enableAIRecommendation: Boolean(userInfo.enableAIRecommendation),
  };
}

export default function ProfilePage() {
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    apiRequest<ProfileResponse>("users/me")
      .then((response) => setForm(toFormData(response)))
      .catch((requestError) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load your profile.",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  function updateField<K extends keyof ProfileForm>(
    key: K,
    value: ProfileForm[K],
  ) {
    setForm((current) => current ? { ...current, [key]: value } : current);
  }

  function updateEducation<K extends keyof Required<StudentEducation>>(
    key: K,
    value: Required<StudentEducation>[K],
  ) {
    setForm((current) =>
      current
        ? { ...current, education: { ...current.education, [key]: value } }
        : current,
    );
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const profileData = {
        FirstName: form.FirstName,
        LastName: form.LastName,
        Mobile: Number(form.Mobile),
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
        educationLevel: form.educationLevel,
        state: form.state,
        city: form.city,
        education: form.education,
        enableAIRecommendation: form.enableAIRecommendation,
      };
      const updated = await apiRequest<ProfileResponse>("users/me", {
        method: "PUT",
        body: JSON.stringify(profileData),
      });
      setForm(toFormData(updated));
      setNotice("Your profile has been updated.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not save your profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className={styles.status}>Loading your profile...</p>;
  }
  if (!form) {
    const needsLogin = error && error.toLowerCase().includes("sign in");
    return (
      <main className={styles.page}>
        <section className={styles.message} role="alert">
          <h1>Profile unavailable</h1>
          <p>{error}</p>
          {needsLogin && <Link href="/login">Sign in</Link>}
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Student account</p>
          <h1>Your profile</h1>
          <p>Keep your information up to date for better scholarship matches.</p>
        </div>
        <Link href="/dashboard">Back to dashboard</Link>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.success} role="status">{notice}</p>}

      <form className={styles.form} onSubmit={saveProfile}>
        <section className={styles.section} aria-labelledby="personal-title">
          <h2 id="personal-title">Personal information</h2>
          <div className={styles.grid}>
            <label>
              First name
              <input
                autoComplete="given-name"
                required
                maxLength={100}
                value={form.FirstName}
                onChange={(event) => updateField("FirstName", event.target.value)}
              />
            </label>
            <label>
              Last name
              <input
                autoComplete="family-name"
                required
                maxLength={100}
                value={form.LastName}
                onChange={(event) => updateField("LastName", event.target.value)}
              />
            </label>
            <label>
              Email address
              <input type="email" value={form.Email} readOnly disabled />
              <small>Email address cannot be changed here.</small>
            </label>
            <label>
              Mobile number
              <input
                autoComplete="tel"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                required
                value={form.Mobile}
                onChange={(event) => updateField("Mobile", event.target.value)}
              />
            </label>
            <label>
              Date of birth
              <input
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={form.dateOfBirth}
                onChange={(event) => updateField("dateOfBirth", event.target.value)}
              />
            </label>
            <label>
              Gender
              <select
                value={form.gender}
                onChange={(event) => updateField("gender", event.target.value)}
              >
                <option value="">Select gender</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </label>
            <label className={styles.full}>
              Education level
              <select
                value={form.educationLevel}
                onChange={(event) => updateField("educationLevel", event.target.value)}
              >
                <option value="">Select education level</option>
                <option>High School</option>
                <option>Undergraduate</option>
                <option>Graduate</option>
                <option>Postgraduate</option>
                <option>PhD</option>
              </select>
            </label>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="education-title">
          <h2 id="education-title">Education details</h2>
          <div className={styles.grid}>
            <label className={styles.full}>
              Class / qualification
              <select
                value={form.education.class}
                onChange={(event) => updateEducation("class", event.target.value)}
              >
                <option value="">Select class or qualification</option>
                {classLevels.map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
            {form.education.class && (
              <>
                <label>
                  Stream / course
                  <input value={form.education.stream} maxLength={150} onChange={(event) => updateEducation("stream", event.target.value)} />
                </label>
                <label>
                  Board / university
                  <input value={form.education.board} maxLength={150} onChange={(event) => updateEducation("board", event.target.value)} />
                </label>
                <label>
                  School / college
                  <input value={form.education.institution} maxLength={200} onChange={(event) => updateEducation("institution", event.target.value)} />
                </label>
                <label>
                  Passing year
                  <input value={form.education.passingYear} maxLength={4} pattern="[0-9]{4}" onChange={(event) => updateEducation("passingYear", event.target.value)} />
                </label>
                <label>
                  Percentage / CGPA
                  <input value={form.education.percentage} maxLength={30} onChange={(event) => updateEducation("percentage", event.target.value)} />
                </label>
                <label>
                  Academic status
                  <select value={form.education.academicStatus} onChange={(event) => updateEducation("academicStatus", event.target.value)}>
                    <option value="">Select status</option>
                    <option>Studying</option>
                    <option>Passed</option>
                  </select>
                </label>
                <label>
                  Category
                  <select value={form.education.category} onChange={(event) => updateEducation("category", event.target.value)}>
                    <option value="">Select category</option>
                    {categories.map((category) => <option key={category}>{category}</option>)}
                  </select>
                </label>
                <label>
                  Annual income range
                  <select value={form.education.incomeRange} onChange={(event) => updateEducation("incomeRange", event.target.value)}>
                    <option value="">Select income range</option>
                    <option>Below 1 Lakh</option>
                    <option>1-3 Lakhs</option>
                    <option>3-5 Lakhs</option>
                    <option>5-8 Lakhs</option>
                    <option>Above 8 Lakhs</option>
                  </select>
                </label>
              </>
            )}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="location-title">
          <h2 id="location-title">Location</h2>
          <div className={styles.grid}>
            <label>
              State
              <input
                value={form.state}
                maxLength={100}
                onChange={(event) => updateField("state", event.target.value)}
              />
            </label>
            <label>
              City
              <input
                value={form.city}
                maxLength={100}
                onChange={(event) => updateField("city", event.target.value)}
              />
            </label>
          </div>
        </section>

        <section className={styles.recommendation}>
          <label>
            <input
              type="checkbox"
              checked={form.enableAIRecommendation}
              onChange={(event) =>
                updateField("enableAIRecommendation", event.target.checked)
              }
            />
            <span>
              <strong>Enable personalized recommendations</strong>
              <small>
                Match opportunities using your education, category, state, and
                gender information.
              </small>
            </span>
          </label>
        </section>

        <div className={styles.actions}>
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save profile"}
          </button>
          <Link href="/dashboard">Cancel</Link>
        </div>
      </form>
    </main>
  );
}
