"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import styles from "./ScholarshipAdminForm.module.css";

interface ScholarshipFormData {
  title: string;
  type: string;
  Amount: string;
  About: string;
  Eligibility: string;
  Deadline: string;
  Benefits: string;
  Region: string;
  Documents: string;
  ApplyLink: string;
  Gender: string;
  Category: string;
  CourseCategory: string;
  State: string;
  Education: string;
  Note: string;
}

interface ScholarshipRecord extends Omit<ScholarshipFormData, "Amount" | "Deadline"> {
  _id: string;
  Amount: number;
  Deadline: string;
}

const emptyForm: ScholarshipFormData = {
  title: "",
  type: "",
  Amount: "",
  About: "",
  Eligibility: "",
  Deadline: "",
  Benefits: "",
  Region: "",
  Documents: "",
  ApplyLink: "",
  Gender: "",
  Category: "",
  CourseCategory: "",
  State: "",
  Education: "",
  Note: "",
};

const classes = [
  "all", "class 1", "class 2", "class 3", "class 4", "class 5", "class 6",
  "class 7", "class 8", "class 9", "class 10", "class 11", "class 12",
  "diploma", "graduation", "post graduation",
];
const categories = [
  "General", "Open", "EWS", "OBC", "OBC-NCL", "OBC-CL", "SEBC", "SC", "ST",
  "VJNT", "NT-A", "NT-B", "NT-C", "NT-D", "SBC", "Minority", "Other", "All",
];
const courses = [
  "engineering", "medical", "management", "arts", "science", "commerce", "other", "all",
];
const states = [
  "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh",
  "goa", "gujarat", "haryana", "himachal pradesh", "jammu and kashmir",
  "jharkhand", "karnataka", "kerala", "madhaya pradesh", "maharashtra",
  "manipur", "meghalaya", "mizoram", "nagaland", "odisha", "punjab",
  "rajasthan", "sikkim", "tamil nadu", "telangana", "tripura", "uttar pradesh",
  "uttarakhand", "west bengal", "all",
];
const requiredFields: (keyof ScholarshipFormData)[] = [
  "title", "type", "Amount", "About", "Eligibility", "Deadline", "Benefits",
  "Region", "Documents", "ApplyLink",
];

function toFormData(item: ScholarshipRecord): ScholarshipFormData {
  return {
    ...item,
    Amount: String(item.Amount),
    Deadline: item.Deadline ? new Date(item.Deadline).toISOString().slice(0, 10) : "",
    Gender: item.Gender ?? "",
    Category: item.Category ?? "",
    CourseCategory: item.CourseCategory ?? "",
    State: item.State ?? "",
    Education: item.Education ?? "",
    Note: item.Note ?? "",
  };
}

export default function ScholarshipAdminForm({ scholarshipId }: { scholarshipId?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<ScholarshipFormData>(emptyForm);
  const [loading, setLoading] = useState(Boolean(scholarshipId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [adminRequired, setAdminRequired] = useState(false);

  useEffect(() => {
    if (!scholarshipId) return;
    apiRequest<{ scholarship: ScholarshipRecord }>(
      `admin/scholarships/${scholarshipId}`,
    )
      .then(({ scholarship }) => setForm(toFormData(scholarship)))
      .catch((requestError) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load this scholarship.",
        );
        setAdminRequired(
          requestError instanceof ApiError && requestError.status === 401,
        );
      })
      .finally(() => setLoading(false));
  }, [scholarshipId]);

  function update<K extends keyof ScholarshipFormData>(
    key: K,
    value: ScholarshipFormData[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const body = { ...form, Amount: Number(form.Amount) };
    try {
      await apiRequest(
        scholarshipId
          ? `admin/scholarships/${scholarshipId}`
          : "admin/scholarships",
        {
          method: scholarshipId ? "PUT" : "POST",
          body: JSON.stringify(body),
        },
      );
      router.push("/admin/dashboard");
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not save this scholarship.",
      );
      setAdminRequired(
        requestError instanceof ApiError && requestError.status === 401,
      );
      setSaving(false);
    }
  }

  if (loading) {
    return <p className={styles.loading}>Loading scholarship details...</p>;
  }

  const field = (
    key: keyof ScholarshipFormData,
    label: string,
    options?: string[],
  ) => (
    <label key={key}>
      {label}
      {options ? (
        <select
          value={form[key]}
          onChange={(event) => update(key, event.target.value)}
        >
          <option value="">Select {label.toLowerCase()}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option === "madhaya pradesh"
                ? "Madhya Pradesh"
                : option.replace(/\b\w/g, (letter) => letter.toUpperCase())}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={
            key === "Amount"
              ? "number"
              : key === "Deadline"
                ? "date"
                : "text"
          }
          min={key === "Amount" ? "0" : undefined}
          step={key === "Amount" ? "any" : undefined}
          required={requiredFields.includes(key)}
          value={form[key]}
          onChange={(event) => update(key, event.target.value)}
        />
      )}
    </label>
  );

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Administration</p>
        <h1>{scholarshipId ? "Edit scholarship" : "Add scholarship"}</h1>
        <p>Keep scholarship details accurate and current for students.</p>
      </header>

      {error && (
        <div className={styles.error} role="alert">
          <p>{error}</p>
          {adminRequired && <Link href="/admin/login">Admin sign in</Link>}
        </div>
      )}

      <form className={styles.form} onSubmit={submit}>
        <div className={styles.grid}>
          {field("title", "Scholarship title")}
          {field("type", "Type", ["government", "private", "other"])}
          {field("Amount", "Amount")}
          {field("Deadline", "Deadline")}
          {field("Region", "Region")}
          {field("Education", "Education level", classes)}
          {field("Gender", "Gender", ["female", "both"])}
          {field("Category", "Category", categories)}
          {field("CourseCategory", "Course category", courses)}
          {field("State", "State", states)}
        </div>

        {(
          [
            ["About", "About"],
            ["Eligibility", "Eligibility"],
            ["Benefits", "Benefits"],
            ["Documents", "Required documents"],
            ["Note", "Additional note"],
          ] as const
        ).map(([name, label]) => (
          <label className={styles.textArea} key={name}>
            {label}
            <textarea
              value={form[name]}
              rows={name === "Note" ? 2 : 4}
              required={name !== "Note"}
              onChange={(event) => update(name, event.target.value)}
            />
          </label>
        ))}

        <label>
          Application URL
          <input
            type="url"
            required
            value={form.ApplyLink}
            onChange={(event) => update("ApplyLink", event.target.value)}
          />
        </label>
        <div className={styles.actions}>
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : scholarshipId ? "Save changes" : "Create scholarship"}
          </button>
          <Link href="/admin/dashboard">Cancel</Link>
        </div>
      </form>
    </main>
  );
}
