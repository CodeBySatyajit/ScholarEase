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

export interface PaginationInfo {
  currentPage: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  nextCursor?: string;
  previousCursor?: string;
}

interface PendingGetRequest {
  key: string;
  controller: AbortController;
  promise: Promise<unknown>;
  subscribers: number;
  abortTimer?: ReturnType<typeof setTimeout>;
}

const pendingGetRequests = new Map<string, PendingGetRequest>();
const pageResponseCache = new Map<
  string,
  { expiresAt: number; payload: unknown }
>();
const pageCacheLifetimeMs = 5_000;

function isPaginatedListRequest(url: string) {
  return /^\/api\/v1\/(?:scholarships(?:\/recommended)?|admin\/scholarships|reviews|users\/me\/saved-scholarships)\?/.test(
    url,
  );
}

async function fetchPayload<T>(
  url: string,
  init: RequestInit,
  headers: Headers,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: init.cache ?? "no-store",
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

function subscribeToGet<T>(
  request: PendingGetRequest,
  signal?: AbortSignal | null,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("The request was aborted.", "AbortError"));
  }
  if (request.abortTimer) {
    clearTimeout(request.abortTimer);
    request.abortTimer = undefined;
  }
  request.subscribers += 1;

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const release = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", abort);
      request.subscribers -= 1;
      if (
        request.subscribers === 0 &&
        pendingGetRequests.get(request.key) === request
      ) {
        request.abortTimer = setTimeout(() => {
          if (
            request.subscribers === 0 &&
            pendingGetRequests.get(request.key) === request
          ) {
            request.controller.abort();
          }
        }, 0);
      }
    };
    const abort = () => {
      release();
      reject(new DOMException("The request was aborted.", "AbortError"));
    };

    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) {
      abort();
      return;
    }
    request.promise.then(
      (payload) => {
        if (settled) return;
        release();
        resolve(payload as T);
      },
      (error: unknown) => {
        if (settled) return;
        release();
        reject(error);
      },
    );
  });
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const url = `/api/v1/${path.replace(/^\/+/, "")}`;
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET") {
    return fetchPayload<T>(url, init, headers).then((payload) => {
      pageResponseCache.clear();
      return payload;
    });
  }

  const headerKey = [...headers.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  );
  const key = `${url}\n${JSON.stringify(headerKey)}\n${init.cache ?? "no-store"}`;
  const cached = pageResponseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload as T;
  }
  if (cached) pageResponseCache.delete(key);

  let request = pendingGetRequests.get(key);
  if (!request) {
    const controller = new AbortController();
    request = {
      key,
      controller,
      subscribers: 0,
      promise: Promise.resolve(),
    };
    const pendingRequest = request;
    request.promise = fetchPayload<T>(
      url,
      { ...init, signal: controller.signal },
      headers,
    )
      .then((payload) => {
        if (isPaginatedListRequest(url)) {
          pageResponseCache.set(key, {
            payload,
            expiresAt: Date.now() + pageCacheLifetimeMs,
          });
        }
        return payload;
      })
      .finally(() => {
        if (pendingGetRequests.get(key) === pendingRequest) {
          pendingGetRequests.delete(key);
        }
      });
    pendingGetRequests.set(key, request);
  }
  return subscribeToGet<T>(request, init.signal);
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
