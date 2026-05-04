import { Router, type Request, type Response } from "express";
import { requireAdmin } from "../../middleware/auth.js";
import { fail, ok } from "../../utils/http.js";
import { buildReportSummary, getReportConfig, updateReportConfig } from "./service.js";

export function createReportRouter() {
  const router = Router();

  router.get("/report/config", async (_req: Request, res: Response) => {
    try {
      return ok(res, await getReportConfig());
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put("/report/config", requireAdmin, async (req: Request, res: Response) => {
    try {
      const convoyStartDate = String(req.body?.convoyStartDate || "").trim();
      if (!convoyStartDate) return fail(res, 400, "convoyStartDate is required");
      const config = await updateReportConfig(convoyStartDate);
      return ok(res, config, "Updated");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("Invalid convoyStartDate")) {
        return fail(res, 400, message);
      }
      return res.status(500).json({ success: false, message });
    }
  });

  router.get("/report/summary", async (req: Request, res: Response) => {
    try {
      const from = typeof req.query.from === "string" ? req.query.from : null;
      const to = typeof req.query.to === "string" ? req.query.to : null;
      return ok(res, await buildReportSummary({ from, to }));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
