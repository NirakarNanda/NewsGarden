import {
  getAllAgents,
  getAgentById,
  type AgentRuntimeState,
} from "../repositories/agent.repository.js";

import {
  getZoneForDepartment,
} from "../config/departments.js";

import {
  BrainAgent,
  AGENT_REGISTRY,
} from "../engine/brain/BrainAgent.js";

import {
  AppError,
} from "../utils/errors.js";

import {
  logger,
} from "../utils/logger.js";

import type {
  CampusAgentView,
} from "../types/campus.js";

/*
 * One shared brain for on-demand dispatches.
 * (The scheduled jobs build their own.)
 */
const brain = new BrainAgent();

/*
 * Canonical task types, mirroring the
 * shared package's TASK_TYPES.
 */
/*
 * Agent -> the only task type it may be dispatched with.
 * Without pairing, any caller could e.g. run layout-edition on
 * a published edition or rewrite articles via the writer agent.
 * (Newspaper compilation stays on its dedicated edition route.)
 */
const AGENT_TASK_TYPES: Record<string, string> = {
  "tech-news-agent": "discover-tech-news",
  "science-news-agent": "discover-science-news",
  "culture-agent": "discover-culture-news",
  "history-agent": "discover-history-news",
  "nature-agent": "discover-nature-news",
  "article-writer-agent": "write-article",
  "editor-agent": "edit-article",
  "headline-agent": "write-headline",
  "illustration-agent": "generate-illustration",
  "image-agent": "generate-image",
  "fact-check-agent": "fact-check",
  "quality-agent": "quality-review",
  "page-layout-agent": "layout-page",
  "edition-layout-agent": "layout-edition",
};

const VALID_TASK_TYPES = new Set(Object.values(AGENT_TASK_TYPES));

export interface DispatchResult {
  taskId: string;
  agentId: string;
  type: string;
  status: "pending";
}

/*
 * Create a task for a specific agent and
 * run it in the background. Lifecycle
 * events (TASK_CREATED, AGENT_STARTED,
 * AGENT_TASK_COMPLETED/FAILED, AGENT_IDLE)
 * flow through the event bus, so the
 * campus UI picks the run up on its next
 * poll — no socket needed.
 */
export async function dispatchAgentTask(
  agentId: string,
  type: string,
  input?: unknown
): Promise<DispatchResult> {

  if (!isNonEmptyString(agentId) || !AGENT_REGISTRY[agentId]) {
    throw AppError.notFound(`Unknown agent: ${agentId}`);
  }

  if (!isNonEmptyString(type) || !VALID_TASK_TYPES.has(type)) {
    throw AppError.badRequest(
      `Unknown task type: ${type}. Valid types: ${[...VALID_TASK_TYPES].join(", ")}`
    );
  }

  if (AGENT_TASK_TYPES[agentId] !== type) {
    throw AppError.badRequest(
      `Agent ${agentId} cannot run task type ${type}; it runs ${AGENT_TASK_TYPES[agentId] ?? "no dispatchable task"}`
    );
  }

  if (
    input !== undefined &&
    (typeof input !== "object" ||
      input === null ||
      Array.isArray(input) ||
      JSON.stringify(input).length > 100_000)
  ) {
    throw AppError.badRequest(
      "Task input must be a JSON object under 100KB"
    );
  }

  const task = await brain.createTask(agentId, type, input);

  // Don't await: the run reports back via events.
  void brain.runTask(task.taskId).catch((error) => {
    logger.error(`Background task ${task.taskId} threw`, error);
  });

  return {
    taskId: task.taskId,
    agentId,
    type,
    status: "pending",
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function listAgents(): Promise<
  CampusAgentView[]
> {

  const agents = getAllAgents();

  return agents.map(toCampusAgentView);
}

export async function getAgentStatus(
  agentId: string
): Promise<CampusAgentView | null> {

  const agent = getAgentById(agentId);

  if (!agent) {

    return null;
  }

  return toCampusAgentView(agent);
}

function toCampusAgentView(
  agent: AgentRuntimeState
): CampusAgentView {

  return {

    agentId: agent.id,

    name: agent.name,

    role: agent.role,

    department: agent.department,

    status: agent.state,

    location: getZoneForDepartment(agent.department),

    currentTaskId: agent.currentTaskId,

    x: agent.x,

    y: agent.y,
  };
}
