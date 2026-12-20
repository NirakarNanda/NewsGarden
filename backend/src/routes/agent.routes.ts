import { Router } from "express";

import {
  listAgentsController,
  getAgent,
  runAgent,
} from "../controllers/agent.controller.js";

import {
  agentRunBody,
  validateRequest,
} from "../middleware/validate.middleware.js";

import { authMiddleware } from "../middleware/auth.middleware.js";

import { mutationLimiter } from "../middleware/rateLimit.middleware.js";

const router = Router();

router.get("/", listAgentsController);

// Dispatching an agent spends AI quota, so it is gated like every
// other mutation when API_KEY is set.
router.post(
  "/:agentId/run",
  authMiddleware,
  mutationLimiter,
  validateRequest({ body: agentRunBody }),
  runAgent
);

router.get("/:agentId", getAgent);

export default router;
