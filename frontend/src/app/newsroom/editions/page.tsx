import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { USE_MOCK, apiGet, str } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import { EmptyState, ErrorState } from "@/components/ui/DataState";
import NewsroomNav from "@/components/layout/NewsroomNav";
import EditionApprovalActions from "@/components/approval/EditionApprovalActions";
import DeleteEditionButton from "@/components/editions/DeleteEditionButton";
import { editionTone, prettyStatus } from "./status";

export const dynamic = "force-dynamic";

export const metadata = { title: "Editions — NewsGarden" };

interface EditionRow {
  editionId: string;
  title: string;
  date: string;
  status: string;
  pages: number;
  articles: number;
  aiFallback: boolean;
}

function normalizeEdition(r: Record<string, unknown>): EditionRow {
  const pageIds = Array.isArray(r.pageIds) ? r.pageIds : [];
  const articleIds = Array.isArray(r.articleIds) ? r.articleIds : [];
  return {
    editionId: str(r.editionId ?? r.id),
    title: str(r.title, "Untitled edition"),
    date: str(r.date),
    status: str(r.status, "draft"),
    pages: pageIds.length,
    articles: articleIds.length,
    aiFallback: r.aiFallback === true,
  };
}

export default async function EditionsPage() {
  let editions: EditionRow[] | null = null;
  if (USE_MOCK) {
    editions = [
      {
        editionId: "demo",
        title: "NewsGarden — Demo Edition",
        date: new Date().toISOString().slice(0, 10),
        status: "in-review",
        pages: 2,
        articles: 4,
        aiFallback: false,
      },
    ];
  }
  try {
    if (USE_MOCK) throw new Error("mock");
    const raw = await apiGet<{ success: boolean; data: unknown }>("/api/editions?limit=50");
    const list = Array.isArray(raw.data) ? (raw.data as Record<string, unknown>[]) : [];
    editions = list.map(normalizeEdition).filter((e) => e.editionId);
    // In-review editions first — they need a human decision.
    editions.sort((a, b) => {
      const aReview = a.status === "in-review" ? 0 : 1;
      const bReview = b.status === "in-review" ? 0 : 1;
      return aReview - bReview;
    });
  } catch {
    if (!USE_MOCK) editions = null;
  }

  return (
    <div className="min-h-screen bg-[#0b0f1a]">
      <NewsroomNav active="/newsroom/editions" />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-[#f2f4ff]">Editions</h1>
        <p className="mt-1 text-sm text-[#b8c0dc]">
          Every edition the newsroom has produced. Only published editions are readable.
        </p>

        {editions === null ? (
          <div className="mt-8 rounded-lg border border-white/10 bg-white/[0.02] p-6">
            <ErrorState
              title="Couldn't load editions"
              detail="The backend didn't respond. Start everything with `npm run dev` from the repo root and try again."
              backHref="/newsroom"
            />
          </div>
        ) : editions.length === 0 ? (
          <div className="mt-8 rounded-lg border border-white/10 bg-white/[0.02]">
            <EmptyState
              title="No editions yet"
              detail="The newsroom hasn't produced an edition. Run one from the campus panel's “Run edition” button, then check back here."
            />
          </div>
        ) : (
          <>
            {(() => {
              const latest = [...editions]
                .filter((e) => e.status === "published")
                .sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0];
              if (!latest) return null;
              return (
                <Link
                  href={`/edition/${latest.editionId}`}
                  className="latest-paper group mt-8 block max-w-2xl rounded-md bg-[#f7f2e7] px-8 py-7 text-[#221c12] shadow-[0_18px_50px_rgba(0,0,0,0.45)] ring-1 ring-black/20 hover:shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
                >
                  <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#8a6d3b]">
                    Latest newspaper — click to read
                  </p>
                  <p
                    className="mt-2 text-4xl font-bold tracking-tight md:text-5xl"
                    style={{ fontFamily: "var(--font-pixel)" }}
                  >
                    {latest.title}
                  </p>
                  <p className="mt-2 text-xs uppercase tracking-[0.25em] text-[#221c12]/55">
                    {formatDate(latest.date) || "Undated"} · {latest.pages}{" "}
                    {latest.pages === 1 ? "page" : "pages"} · {latest.articles}{" "}
                    {latest.articles === 1 ? "article" : "articles"}
                  </p>
                  <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#221c12]/80 transition-transform group-hover:translate-x-1">
                    Open the paper <ArrowRight size={15} />
                  </p>
                </Link>
              );
            })()}
            <ul className="mt-8 space-y-3">
            {editions.map((e) => (
              <li
                key={e.editionId}
                className="rounded-lg border border-white/10 bg-white/[0.02] transition-colors hover:border-white/20 hover:bg-white/[0.04]"
              >
                <Link
                  href={`/edition/${e.editionId}`}
                  className="group flex flex-wrap items-center gap-4 px-5 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-[#f2f4ff]">{e.title}</p>
                    <p className="mt-0.5 text-sm text-[#8f97b8]">
                      {formatDate(e.date) || "Undated"} · {e.pages} {e.pages === 1 ? "page" : "pages"} ·{" "}
                      {e.articles} {e.articles === 1 ? "article" : "articles"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={editionTone(e.status)}>{prettyStatus(e.status)}</Badge>
                    {e.status === "in-review" && <Badge tone="amber">Needs your review</Badge>}
                    {e.aiFallback && <Badge tone="amber">Built without AI</Badge>}
                  </div>
                  <ArrowRight
                    size={16}
                    className="text-[#8f97b8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#f2f4ff]"
                  />
                </Link>
                <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-5 py-3">
                  {(e.status === "in-review" ||
                    e.status === "compiled" ||
                    e.status === "approved") && (
                    <EditionApprovalActions
                      editionId={e.editionId}
                      compact
                      initialDone={e.status === "approved" ? "approved" : null}
                    />
                  )}
                  <span className="ml-auto">
                    <DeleteEditionButton editionId={e.editionId} title={e.title} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
          </>
        )}
      </main>
    </div>
  );
}
