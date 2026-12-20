import {
  Approval,
} from "../models/Approval.js";

import {
  Article,
} from "../models/Article.js";

import {
  Edition as EditionModel,
} from "../models/Edition.js";

import {
  findEditionById,
  setEditionStatus,
} from "../repositories/edition.repository.js";

import {
  getEditionWithPages,
} from "./edition.service.js";

import type {
  EditionWithPages,
} from "../types/edition.js";

import {
  toEditionRecord,
} from "./edition.service.js";

import {
  logEvent,
} from "./activity.service.js";

import { newId } from "../utils/ids.js";

import { AppError } from "../utils/errors.js";

import type {
  Approval as ApprovalRecord,
  ApprovalStatus,
} from "../types/edition.js";

import type {
  Edition,
} from "../types/edition.js";

export interface DecideInput {
  note?: string;

  decidedBy?: string;
}

// Lists editions waiting for a human decision, each with its pages
// and articles. This is what the approval panel renders.
export async function getPendingApprovals(): Promise<EditionWithPages[]> {

  const editions = await EditionModel.find({
    status: "in-review",
  })
    .sort({ date: -1 })
    .lean();

  const pending: EditionWithPages[] = [];

  for (const edition of editions) {

    pending.push(
      await getEditionWithPages(edition.editionId)
    );
  }

  return pending;
}

// Asks a human to approve the edition.
// Marks the edition "in-review" and opens a pending approval.
// Idempotent: if a pending approval already exists for the edition,
// it is returned instead of creating a second one.
export async function requestApproval(
  editionId: string,
  decidedBy?: string
): Promise<ApprovalRecord> {

  const edition = await findEditionById(editionId);

  if (!edition) {

    throw AppError.notFound(
      `Edition not found: ${editionId}`
    );
  }

  if (edition.status === "published") {

    throw AppError.conflict(
      "Edition is already published"
    );
  }

  const existing = await Approval.findOne({
    editionId,

    status: "pending",
  })
    .sort({ createdAt: -1 })
    .lean();

  if (existing) {

    // Self-heal: a pending approval exists but the edition never
    // reached in-review (interrupted flow). Fix the status.
    if (edition.status !== "in-review") {

      await setEditionStatus(editionId, "in-review");
    }

    return toApprovalRecord(existing);
  }

  let created;
  try {

    created =
      await createPendingApproval(editionId, decidedBy);

  } catch (error) {

    // Lost a race against the one-pending unique index: return
    // the winner's record instead of failing.
    if (
      typeof error === "object" &&
      error !== null &&
      (error as { code?: number }).code === 11000
    ) {

      const winner = await Approval.findOne({
        editionId,
        status: "pending",
      }).lean();

      if (winner) {

        return toApprovalRecord(winner);
      }
    }

    throw error;
  }

  await setEditionStatus(editionId, "in-review");

  await logEvent({
    name: "EDITION_READY_FOR_APPROVAL",

    payload: {
      editionId,

      approvalId: created.approvalId,
    },
  });

  return toApprovalRecord(created);
}

// Creates the pending Approval document. Single place where
// pending approvals are born.
async function createPendingApproval(
  editionId: string,
  decidedBy?: string
): Promise<{
  approvalId: string;

  editionId: string;

  status: ApprovalStatus;

  decidedBy?: string;
}> {

  const created = await Approval.create({
    approvalId: newId(),

    editionId,

    status: "pending" as ApprovalStatus,

    decidedBy,
  });

  return {
    approvalId: created.approvalId,

    editionId: created.editionId,

    status: created.status as ApprovalStatus,

    decidedBy: created.decidedBy,
  };
}

// Startup backfill: editions that reached in-review before the
// approval record existed (or whose record was lost) get a pending
// approval so the human gate keeps working. Returns how many were
// created.
export async function backfillPendingApprovals(): Promise<number> {

  const editions = await EditionModel.find({
    status: "in-review",
  })
    .select("editionId")
    .lean();

  let created = 0;

  for (const edition of editions) {

    const any = await Approval.findOne({
      editionId: edition.editionId,
    })
      .select("_id")
      .lean();

    if (!any) {

      await createPendingApproval(edition.editionId);

      created += 1;
    }
  }

  return created;
}

// Approves the edition. This does NOT publish it.
export async function approveEdition(
  editionId: string,
  input: DecideInput = {}
): Promise<ApprovalRecord> {

  const approval = await decideOnEdition(
    editionId,
    "approved",
    input
  );

  await logEvent({
    name: "EDITION_APPROVED",

    agentId: input.decidedBy,

    payload: {
      editionId,

      approvalId: approval.approvalId,
    },
  });

  return approval;
}

// Sends the edition back for revision.
export async function requestRevision(
  editionId: string,
  input: DecideInput = {}
): Promise<ApprovalRecord> {

  const approval = await decideOnEdition(
    editionId,
    "revision-requested",
    input
  );

  await logEvent({
    name: "EDITION_REVISION_REQUESTED",

    agentId: input.decidedBy,

    payload: {
      editionId,

      approvalId: approval.approvalId,

      note: input.note,
    },
  });

  return approval;
}

// Publishes the edition. Enforces the product rule:
// publishing is only allowed after a human approval.
export async function publishEdition(
  editionId: string,
  decidedBy?: string
): Promise<Edition> {

  const edition = await findEditionById(editionId);

  if (!edition) {

    throw AppError.notFound(
      `Edition not found: ${editionId}`
    );
  }

  if (edition.status === "published") {

    throw AppError.conflict(
      "Edition is already published"
    );
  }

  // The LATEST approval decision must be "approved". An older
  // approval must not publish an edition that was sent back for
  // revision and re-submitted (new pending record) since.
  const latest = await Approval.findOne({
    editionId,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (!latest || latest.status !== "approved") {

    throw AppError.forbidden(
      "Edition must be approved before publishing"
    );
  }

  if (
    edition.status !== "approved" &&
    edition.status !== "compiled"
  ) {

    throw AppError.forbidden(
      "Edition must be approved before publishing"
    );
  }

  const approved = latest;

  // One batched update for every article on the edition.
  await Article.updateMany(
    { articleId: { $in: edition.articleIds } },
    { status: "published" }
  );

  const published =
    await setEditionStatus(editionId, "published");

  if (!published) {

    throw AppError.notFound(
      `Edition not found: ${editionId}`
    );
  }

  await logEvent({
    name: "EDITION_PUBLISHED",

    agentId: decidedBy,

    payload: {
      editionId,

      approvalId: approved.approvalId,
    },
  });

  return toEditionRecord(published);
}

async function decideOnEdition(
  editionId: string,
  status: ApprovalStatus,
  input: DecideInput
): Promise<ApprovalRecord> {

  const edition = await findEditionById(editionId);

  if (!edition) {

    throw AppError.notFound(
      `Edition not found: ${editionId}`
    );
  }

  if (edition.status === "published") {

    throw AppError.conflict(
      "Edition is already published"
    );
  }

  const pending = await Approval.findOne({
    editionId,

    status: "pending",
  })
    .sort({ createdAt: -1 })
    .lean();

  if (!pending) {

    // Self-heal for legacy data: the edition reached in-review
    // before any approval record existed (the old EditionManager
    // flow). Create the pending record on the spot and continue
    // instead of failing the human's click.
    const anyApproval = await Approval.findOne({
      editionId,
    })
      .select("_id")
      .lean();

    if (!anyApproval && edition.status === "in-review") {

      const healed =
        await createPendingApproval(editionId, input.decidedBy);

      return decideOnExistingApproval(
        healed.approvalId,
        editionId,
        status,
        input
      );
    }

    throw AppError.conflict(
      `No pending approval for edition: ${editionId}`
    );
  }

  return decideOnExistingApproval(
    pending.approvalId,
    editionId,
    status,
    input
  );
}

async function decideOnExistingApproval(
  approvalId: string,
  editionId: string,
  status: ApprovalStatus,
  input: DecideInput
): Promise<ApprovalRecord> {

  // Only a still-pending record can be decided: two concurrent
  // approve/revise clicks must not both succeed (last-wins).
  const decided = await Approval.findOneAndUpdate(
    { approvalId, status: "pending" },
    {
      status,

      note: input.note,

      decidedBy: input.decidedBy,

      decidedAt: new Date(),
    },
    { new: true }
  ).lean();

  if (!decided) {

    throw AppError.conflict(
      `Approval already decided for edition: ${editionId}`
    );
  }

  const editionStatus =
    status === "approved" ? "approved" : "revision-requested";

  await setEditionStatus(editionId, editionStatus);

  return toApprovalRecord(decided);
}

function toApprovalRecord(
  approval: {
    approvalId: string;

    editionId: string;

    status: ApprovalStatus;

    note?: string;

    decidedBy?: string;

    decidedAt?: Date;
  }
): ApprovalRecord {

  return {

    approvalId: approval.approvalId,

    editionId: approval.editionId,

    status: approval.status,

    note: approval.note,

    decidedBy: approval.decidedBy,

    decidedAt: approval.decidedAt?.toISOString(),
  };
}
