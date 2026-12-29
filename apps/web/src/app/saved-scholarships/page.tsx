import type { Metadata } from "next";
import StudentScholarships from "../StudentScholarships";

export const metadata: Metadata = {
  title: "Saved scholarships",
};

export default function SavedScholarshipsPage() {
  return <StudentScholarships mode="saved" />;
}
