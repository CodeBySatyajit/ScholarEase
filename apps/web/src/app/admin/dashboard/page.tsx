import type { Metadata } from "next";
import AdminDashboard from "../AdminDashboard";

export const metadata: Metadata = {
  title: "Admin dashboard",
};

export default function AdminDashboardPage() {
  return <AdminDashboard />;
}
