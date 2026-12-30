import type { Metadata } from "next";
import AuthPanel from "@/components/AuthPanel";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignupPage() {
  return <AuthPanel mode="signup" />;
}
