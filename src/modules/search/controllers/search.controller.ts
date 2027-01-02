import type { NextFunction, Request, Response } from "express";
import { getSearchConfig } from "../config/search.config";
import { SearchService } from "../services/search.service";
import type { SearchActorContext } from "../types/search.types";
import { SearchError } from "../utils/errors";
import { hashSessionIdentifier } from "../utils/normalization";
import {
  validateFacetsQuery,
  validateHistoryLimitQuery,
  validatePostSearchBody,
  validateReindexBody,
  validateSearchQuery,
  validateSuggestionsQuery,
} from "../validators/search.validator";
import { enqueueScholarshipsForEmbedding } from "../../../workers/embedding.worker";

interface SessionUserLike {
  id?: unknown;
}

interface RequestWithSession extends Request {
  session?: {
    user?: SessionUserLike;
    admin?: SessionUserLike;
  };
  sessionID?: string;
}

function buildActorContext(req: Request): SearchActorContext {
  const sessionReq = req as RequestWithSession;
  const config = getSearchConfig();

  if (sessionReq.session?.admin?.id) {
    return {
      actorType: "admin",
      actorId: String(sessionReq.session.admin.id),
      sessionHash: sessionReq.sessionID
        ? hashSessionIdentifier(sessionReq.sessionID, config.cursorSecret)
        : null,
    };
  }
  if (sessionReq.session?.user?.id) {
    return {
      actorType: "user",
      actorId: String(sessionReq.session.user.id),
      sessionHash: sessionReq.sessionID
        ? hashSessionIdentifier(sessionReq.sessionID, config.cursorSecret)
        : null,
    };
  }

  return {
    actorType: "anonymous",
    actorId: null,
    sessionHash: sessionReq.sessionID
      ? hashSessionIdentifier(sessionReq.sessionID, config.cursorSecret)
      : null,
  };
}

function handleSearchError(error: unknown, res: Response): void {
  if (error instanceof SearchError) {
    res.status(error.status).json({
      success: false,
      error: error.message,
      code: error.code,
    });
    return;
  }

  console.error("Search request failed:", error);
  res.status(500).json({
    success: false,
    error: "Search could not be completed right now.",
    code: "SEARCH_INTERNAL_ERROR",
  });
}

function monitorLatency(res: Response, startedAt: number, routeLabel: string): void {
  const elapsedMs = Math.round((performance.now() - startedAt) * 100) / 100;
  res.setHeader("X-Search-Latency-Ms", String(elapsedMs));
  if (elapsedMs > 500) {
    console.warn(`[search-latency] ${routeLabel} took ${elapsedMs}ms (>500ms target)`);
  }
}

export class SearchController {
  constructor(private readonly searchService = new SearchService()) {}

  search = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    const startedAt = performance.now();
    try {
      const input = validateSearchQuery(req.query as Record<string, unknown>);
      const payload = await this.searchService.search(input, buildActorContext(req));
      monitorLatency(res, startedAt, "GET /api/v1/search");
      res.json(payload);
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  suggestions = async (req: Request, res: Response): Promise<void> => {
    const startedAt = performance.now();
    try {
      const input = validateSuggestionsQuery(req.query as Record<string, unknown>);
      const data = await this.searchService.suggest(input, buildActorContext(req));
      monitorLatency(res, startedAt, "GET /api/v1/search/suggestions");
      res.json({
        success: true,
        query: input.q,
        ...data,
      });
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  facets = async (req: Request, res: Response): Promise<void> => {
    const startedAt = performance.now();
    try {
      const input = validateFacetsQuery(req.query as Record<string, unknown>);
      const facets = await this.searchService.getFacets(input, buildActorContext(req));
      monitorLatency(res, startedAt, "GET /api/v1/search/facets");
      res.json({
        success: true,
        query: input.q,
        facets,
      });
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  semantic = async (req: Request, res: Response): Promise<void> => {
    const startedAt = performance.now();
    try {
      const input = validatePostSearchBody(req.body, "semantic");
      const payload = await this.searchService.search(input, buildActorContext(req));
      monitorLatency(res, startedAt, "POST /api/v1/search/semantic");
      res.json(payload);
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  hybrid = async (req: Request, res: Response): Promise<void> => {
    const startedAt = performance.now();
    try {
      const input = validatePostSearchBody(req.body, "hybrid");
      const payload = await this.searchService.search(input, buildActorContext(req));
      monitorLatency(res, startedAt, "POST /api/v1/search/hybrid");
      res.json(payload);
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  popular = async (req: Request, res: Response): Promise<void> => {
    try {
      const limit = validateHistoryLimitQuery(req.query as Record<string, unknown>);
      const items = await this.searchService.getPopular(limit);
      res.json({ success: true, popular: items });
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  recent = async (req: Request, res: Response): Promise<void> => {
    try {
      const limit = validateHistoryLimitQuery(req.query as Record<string, unknown>);
      const items = await this.searchService.getRecent(buildActorContext(req), limit);
      res.json({ success: true, recent: items });
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  health = async (_req: Request, res: Response): Promise<void> => {
    try {
      const report = await this.searchService.getHealth();
      res.json({ success: true, ...report });
    } catch (error) {
      handleSearchError(error, res);
    }
  };

  reindex = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = validateReindexBody(req.body);
      const summary = await enqueueScholarshipsForEmbedding({
        scholarshipIds: body.scholarshipIds,
        force: body.force,
      });
      res.status(202).json({
        success: true,
        ...summary,
      });
    } catch (error) {
      handleSearchError(error, res);
    }
  };
}
