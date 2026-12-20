import {
  randomUUID,
} from "crypto";

import {
  BaseAgent,
  type AgentResult,
} from "../BaseAgent.js";

import type {
  AgentTask,
} from "../../../types/task.js";

import {
  RssReader,
} from "../../tools/web/RssReader.js";

import {
  techNewsSources,
} from "../../../config/sources.js";

import {
  Article,
} from "../../../models/Article.js";

import {
  normalizeUrl,
} from "../../memory/SourceMemory.js";

export class TechNewsAgent
  extends BaseAgent {

  id = "tech-news-agent";

  name = "Tech News Agent";

  role = "Global Technology News Discovery";

  department = "discovery";

  private rssReader =
    new RssReader();

  async execute(
    task: AgentTask
  ): Promise<AgentResult> {

    this.log(
      "Starting technology news discovery..."
    );

    try {

      // Get stories from RSS feeds.
      const stories =
        await this.rssReader.readFeeds(
          techNewsSources
        );

      this.log(
        `Collected ${stories.length} RSS stories.`
      );

      let newStories = 0;

      let duplicateStories = 0;

      const articleIds: string[] = [];

      const seenInRun = new Set<string>();

      // Process every discovered story.
      for (const story of stories) {

        const normalized = normalizeUrl(story.url);

        if (seenInRun.has(normalized)) {

          duplicateStories++;

          continue;
        }

        seenInRun.add(normalized);

        // Check whether we already know this article.
        const existing =
          await Article.findOne({
            url: { $in: [story.url, normalized] },
          });

        if (existing) {

          duplicateStories++;

          continue;
        }

        const articleId = randomUUID();

        // Save new article (normalized URL so dedupe survives restarts).
        try {

          await Article.create({

          articleId,

          title: story.title,

          url: normalized,

          source: story.source,

          summary: story.summary,

          publishedAt:
            story.publishedAt,

          discoveredAt: new Date(),

          category: "technology",

          status: "discovered",
          });

        } catch (error) {

          // Duplicate key from a concurrent desk: skip, don't fail the desk.
          if (
            typeof error === "object" &&
            error !== null &&
            (error as { code?: number }).code === 11000
          ) {

            duplicateStories++;

            continue;
          }

          throw error;
        }

        articleIds.push(articleId);

        newStories++;
      }

      this.log(
        `Saved ${newStories} new stories.`
      );

      this.log(
        `Skipped ${duplicateStories} duplicates.`
      );

      return {

        success: true,

        output: {

          discovered:
            stories.length,

          newStories,

          duplicateStories,

          // The workflow builds the edition from articleIds; without
          // this every tech story was silently dropped.
          articleIds,

          taskId: task.id,
        },
      };

    } catch (error) {

      this.log(
        "Technology news discovery failed."
      );

      return {

        success: false,

        error:
          error instanceof Error
            ? error.message
            : "Unknown error",
      };
    }
  }
}