import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import NewspaperPage from "@/components/newspaper/NewspaperPage";
import type { Article } from "@/types/article";

// Vitest has no React plugin here, so JSX in components compiles to
// React.createElement against a free React identifier.
(globalThis as { React?: typeof React }).React = React;

function article(id: string, title: string): Article {
  return {
    articleId: id,
    title,
    url: "",
    source: "NewsGarden",
    body: "Body text.",
    category: "Science",
    status: "ready",
  };
}

function render(pageNumber: number, articles: Article[]): string {
  return renderToStaticMarkup(
    createElement(NewspaperPage, {
      pageNumber,
      title: "NewsGarden",
      date: "Dec 20, 2026",
      articles,
    }),
  );
}

describe("NewspaperPage", () => {
  it("renders every article on an inner page, including the first", () => {
    const html = render(2, [
      article("a1", "Inner lead story"),
      article("a2", "Second story"),
    ]);

    expect(html).toContain("Inner lead story");
    expect(html).toContain("Second story");
  });

  it("renders a one-article last page instead of a blank sheet", () => {
    const html = render(4, [article("a1", "Only story on page four")]);

    expect(html).toContain("Only story on page four");
    expect(html).not.toContain("still being written");
  });

  it("still renders the front-page lead and the rest", () => {
    const html = render(1, [
      article("a1", "Front lead story"),
      article("a2", "Front second story"),
    ]);

    expect(html).toContain("Front lead story");
    expect(html).toContain("Front second story");
  });
});
