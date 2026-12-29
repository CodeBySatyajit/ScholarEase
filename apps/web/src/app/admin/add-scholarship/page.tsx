import type { Metadata } from "next";
import ScholarshipAdminForm from "../ScholarshipAdminForm";

export const metadata: Metadata = {
  title: "Add scholarship",
};

export default function AddScholarshipPage() {
  return <ScholarshipAdminForm />;
}
