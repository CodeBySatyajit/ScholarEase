import type { Metadata } from "next";
import ScholarshipAdminForm from "../../ScholarshipAdminForm";

export const metadata: Metadata = {
  title: "Edit scholarship",
};

export default async function EditScholarshipPage({
  params,
}: PageProps<"/admin/edit-scholarship/[id]">) {
  const { id } = await params;
  return <ScholarshipAdminForm scholarshipId={id} />;
}
