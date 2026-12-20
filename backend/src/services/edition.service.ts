import {
  findEditionById,
  listEditions,
  findPagesByEditionId,
} from "../repositories/edition.repository.js";

import { findArticlesByIds } from "../repositories/article.repository.js";

import { AppError } from "../utils/errors.js";

import type { Edition, EditionWithPages, NewspaperPage, PageSlot } from "../types/edition.js";

import type { ArticleView } from "../types/article.js";

import { ARTICLES_PER_PAGE, EDITION_STAGES } from "@newsgarden/shared";

export async function listEditionsService(
  limit = 20,
  offset = 0,
  status?: string
): Promise<Edition[]> {
  const editions = await listEditions(limit, offset, status);

  return editions.map(toEditionRecord);
}

export async function getEditionById(editionId: string): Promise<Edition> {
  const edition = await findEditionById(editionId);

  if (!edition) {
    throw AppError.notFound(`Edition not found: ${editionId}`);
  }

  return toEditionRecord(edition);
}

// Three batched queries (edition, pages, articles): no N+1.
export async function getEditionWithPages(editionId: string): Promise<EditionWithPages> {
  const edition = await getEditionById(editionId);

  const pages = await findPagesByEditionId(editionId);

  const articles = await findArticlesByIds(edition.articleIds);

  return {
    ...edition,

    pages: pages.map(toNewspaperPageRecord),

    articles: articles.map(toArticleView),
  };
}

export function toEditionRecord(edition: {
  editionId: string;

  title: string;

  date: Date;

  status: Edition["status"];

  pageIds: string[];

  articleIds: string[];

  stagesCompleted?: string[];

  aiFallback?: boolean;

  failureReason?: string;
}): Edition {
  const stagesCompleted = edition.stagesCompleted ?? [];

  const pagesCompleted = edition.pageIds.length;

  // Planned page count: laid-out pages, or an estimate from the
  // article count until layout runs.
  const pagesTotal = Math.max(
    pagesCompleted,
    Math.ceil(edition.articleIds.length / ARTICLES_PER_PAGE),
  );

  return {
    editionId: edition.editionId,

    title: edition.title,

    date: edition.date.toISOString().slice(0, 10),

    status: edition.status,

    pageIds: edition.pageIds,

    articleIds: edition.articleIds,

    stagesCompleted,

    aiFallback: edition.aiFallback ?? false,

    failureReason: edition.failureReason,

    pagesCompleted,

    pagesTotal,

    currentStage: deriveCurrentStage(edition.status, stagesCompleted),
  };
}

/*
 * Index into EDITION_STAGES. Late statuses imply the full pipeline
 * ran, even for editions created before stage tracking existed.
 */
function deriveCurrentStage(status: Edition["status"], stagesCompleted: string[]): number {
  if (
    status === "in-review" ||
    status === "approved" ||
    status === "compiled" ||
    status === "published" ||
    status === "revision-requested"
  ) {
    return EDITION_STAGES.length;
  }

  return Math.min(stagesCompleted.length, EDITION_STAGES.length);
}

function toNewspaperPageRecord(page: {
  pageId: string;

  editionId: string;

  pageNumber: number;

  slots: PageSlot[];

  status?: "draft" | "approved";

  approvedAt?: Date;
}): NewspaperPage {
  return {
    pageId: page.pageId,

    editionId: page.editionId,

    pageNumber: page.pageNumber,

    slots: page.slots,

    status: page.status ?? "draft",

    approvedAt: page.approvedAt?.toISOString(),
  };
}

function toArticleView(article: {
  articleId: string;

  title: string;

  url: string;

  source: string;

  summary?: string;

  headline?: string;

  body?: string;

  imageUrl?: string;

  imageCredit?: string;

  imageSourceUrl?: string;

  publishedAt?: Date;

  discoveredAt: Date;

  category: string;

  status: ArticleView["status"];
}): ArticleView {
  return {
    articleId: article.articleId,

    title: article.title,

    url: article.url,

    source: article.source,

    summary: article.summary,

    // Approver must be able to read what they are approving.
    headline: article.headline,

    body: article.body,

    imageUrl: article.imageUrl,

    imageCredit: article.imageCredit,

    imageSourceUrl: article.imageSourceUrl,

    publishedAt: article.publishedAt?.toISOString(),

    discoveredAt: article.discoveredAt.toISOString(),

    category: article.category,

    status: article.status,
  };
}

/*
 * Delete an edition and its pages. Approvals tied to the edition
 * are removed as well. Throws 404 when the edition does not exist.
 */
export async function deleteEditionService(
  editionId: string
): Promise<void> {

  const { deleteEdition } = await import(
    "../repositories/edition.repository.js"
  );

  const { Approval } = await import(
    "../models/Approval.js"
  );

  const existing = await findEditionById(editionId);

  if (!existing) {
    throw AppError.notFound(`Edition not found: ${editionId}`);
  }

  if (existing.status === "published") {
    throw AppError.conflict(
      "Published editions cannot be deleted"
    );
  }

  const { getEditionRunState } = await import(
    "./editionRun.service.js"
  );

  const run = getEditionRunState();

  if (run.running && run.editionId === editionId) {
    throw AppError.conflict(
      "Edition is currently building; wait for the run to finish"
    );
  }

  const removed = await deleteEdition(editionId);

  if (!removed) {
    throw AppError.notFound(`Edition not found: ${editionId}`);
  }

  await Approval.deleteMany({ editionId });
}
