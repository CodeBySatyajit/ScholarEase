import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { getSearchConfig } from "../config/search.config";
import { SearchController } from "../controllers/search.controller";

export interface SearchRouterAuthMiddleware {
  requireAdmin: RequestHandler;
  requireWebOrigin: RequestHandler;
}

export function createSearchRouter(
  auth: SearchRouterAuthMiddleware,
  controller = new SearchController(),
): Router {
  const router = Router();
  const { rateLimit: limits } = getSearchConfig();

  const createLimiter = (max: number) =>
    rateLimit({
      windowMs: limits.windowMs,
      max,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: "Too many search requests. Please slow down and try again.",
        code: "SEARCH_RATE_LIMITED",
      },
    });

  const searchLimiter = createLimiter(limits.searchMaxRequests);
  const suggestionsLimiter = createLimiter(limits.suggestionsMaxRequests);
  const semanticLimiter = createLimiter(limits.semanticMaxRequests);
  const hybridLimiter = createLimiter(limits.semanticMaxRequests);

  router.get("/api/v1/search", searchLimiter, controller.search);
  router.get("/api/v1/search/suggestions", suggestionsLimiter, controller.suggestions);
  router.get("/api/v1/search/facets", searchLimiter, controller.facets);
  router.post("/api/v1/search/semantic", semanticLimiter, controller.semantic);
  router.post("/api/v1/search/hybrid", hybridLimiter, controller.hybrid);
  router.get("/api/v1/search/popular", searchLimiter, controller.popular);
  router.get("/api/v1/search/recent", searchLimiter, controller.recent);

  // Admin-only search health and reindex triggers
  router.get("/api/v1/search/health", auth.requireAdmin, controller.health);
  router.post(
    "/api/v1/search/reindex",
    auth.requireWebOrigin,
    auth.requireAdmin,
    controller.reindex,
  );

  return router;
}
