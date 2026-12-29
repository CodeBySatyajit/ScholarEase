import type { Metadata } from "next";
import ReviewsPage from "./ReviewsPage";

export const metadata: Metadata = {
  title: "Student stories",
  description: "Read and share student scholarship experiences.",
};

export default function ReviewsRoute() {
  return <ReviewsPage />;
}
