"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export default function RetryButton({
  className,
  children = "Retry",
}: {
  className?: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  return (
    <button
      className={className}
      type="button"
      onClick={() => router.refresh()}
    >
      {children}
    </button>
  );
}
