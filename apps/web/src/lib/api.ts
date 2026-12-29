"use client";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api/v1/${path.replace(/^\/+/, "")}`, {
    ...init,
    headers,
    credentials: "same-origin",
  });
  const contentType = response.headers.get("content-type") ?? "";
  const payload: unknown = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : "The request could not be completed.";
    throw new ApiError(message, response.status);
  }
  if (payload === null) {
    throw new Error("The server returned an unexpected response.");
  }
  return payload as T;
}

export interface SessionData {
  user: {
    id: string;
    FirstName: string;
    LastName: string;
    Email: string;
    Mobile: number | null;
    profilePicture?: string | null;
    authMethod?: string;
  } | null;
  admin: {
    id: string;
    username: string;
    email: string;
  } | null;
}
