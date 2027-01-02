export class SearchError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "SearchError";
  }
}

export class SearchValidationError extends SearchError {
  constructor(message: string) {
    super(message, 400, "SEARCH_VALIDATION_ERROR");
    this.name = "SearchValidationError";
  }
}

export class SearchUnauthorizedError extends SearchError {
  constructor(message = "Please sign in to access this search scope.") {
    super(message, 401, "SEARCH_UNAUTHORIZED");
    this.name = "SearchUnauthorizedError";
  }
}

export class SearchForbiddenError extends SearchError {
  constructor(message = "You do not have permission for this search operation.") {
    super(message, 403, "SEARCH_FORBIDDEN");
    this.name = "SearchForbiddenError";
  }
}

export class SearchUnavailableError extends SearchError {
  constructor(message = "Search service is temporarily unavailable.") {
    super(message, 503, "SEARCH_UNAVAILABLE");
    this.name = "SearchUnavailableError";
  }
}

export class SearchTimeoutError extends SearchError {
  constructor(message = "Search request timed out. Please try again.") {
    super(message, 504, "SEARCH_TIMEOUT");
    this.name = "SearchTimeoutError";
  }
}
