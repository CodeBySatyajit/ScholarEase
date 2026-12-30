import type { Metadata } from "next";
import StudentScholarships from "../../StudentScholarships";

export const metadata: Metadata = {
  title: "Scholarship recommendations",
};

export default function RecommendedScholarshipsPage() {
  return <StudentScholarships mode="recommended" />;
}
