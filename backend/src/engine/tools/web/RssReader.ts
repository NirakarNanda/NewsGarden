import Parser from "rss-parser";
import { isSafePublicUrl } from "../../utils/urlGuard.js";

export interface RssStory {
  title: string;
  url: string;
  source: string;
  publishedAt?: Date;
  summary?: string;
}

export class RssReader {
  private parser: Parser;

  constructor() {
    // Bound every feed fetch: one hung feed must not stall
    // discovery (rss-parser otherwise waits far longer).
    this.parser = new Parser({
      timeout: 15000,
      maxRedirects: 5,
    });
  }

  // Read one RSS feed.
  async readFeed(
    feedUrl: string,
    sourceName: string
  ): Promise<RssStory[]> {
    const feed = await this.parser.parseURL(feedUrl);

    return feed.items
      .filter(
        (item) =>
          item.title && item.link && isSafePublicUrl(item.link)
      )
      .map((item) => ({
        title: item.title!.trim(),

        url: item.link!,

        source: sourceName,

        publishedAt: parseDate(item.isoDate),

        summary: item.contentSnippet?.trim(),
      }));
  }

  // Read several feeds in parallel without stopping if one
  // fails. Order follows the input list, not completion order.
  async readFeeds(
    feeds: {
      url: string;
      source: string;
    }[]
  ): Promise<RssStory[]> {

    const settled =
      await Promise.allSettled(
        feeds.map((feed) =>
          this.readFeed(feed.url, feed.source)
        )
      );

    const results: RssStory[] = [];

    settled.forEach((result, i) => {

      const feed = feeds[i]!;

      if (result.status === "fulfilled") {

        results.push(...result.value);

        console.log(
          `📰 ${feed.source}: ${result.value.length} stories`
        );

      } else {

        console.error(
          `❌ Failed to read ${feed.source}`,

          result.reason instanceof Error
            ? result.reason.message
            : result.reason
        );
      }
    });

    return results;
  }
}
function parseDate(value?: string): Date | undefined {

  if (!value) {

    return undefined;
  }

  const date = new Date(value);

  // An invalid Date would fail Mongoose casting downstream and
  // take the whole discovery batch with it.
  return Number.isNaN(date.getTime()) ? undefined : date;
}
