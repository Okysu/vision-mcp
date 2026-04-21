/**
 * UI diff checking tool for vision-mcp.
 *
 * Provides the `ui_diff_check` MCP tool that compares two UI screenshots
 * (before vs after) using the VisionClient's multimodal capabilities.
 */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { VisionClient } from "../clients/vision-client.js";
import { loadImageAsBase64 } from "../utils/image.js";
import { safeLog } from "../utils/errors.js";
import type { ImageInput, ToolResult } from "../types/index.js";

const UiDiffSchema = z.object({
  image_before: z.string().min(1, "image_before must be a non-empty string"),
  image_after: z.string().min(1, "image_after must be a non-empty string"),
  description: z.string().optional(),
});

function buildComparisonPrompt(description?: string): string {
  const base = [
    "Compare the two provided images ('before' and 'after').",
    "Identify all visual differences including layout changes, element additions or removals, color or styling differences, and text changes.",
    "For each difference: describe what changed, where it appears in the UI, and whether it is an improvement or regression.",
  ].join(" ");

  const context = description?.trim()
    ? `Additional context from the user: ${description.trim()}. Take this into account when analyzing the differences.`
    : "";

  return [base, context, "Provide a structured summary of your findings."]
    .filter(Boolean)
    .join("\n");
}

/**
 * Register the `ui_diff_check` tool for comparing before/after UI screenshots.
 *
 * @param server - The McpServer instance to register the tool on.
 * @param client - The VisionClient to use for multimodal analysis.
 */
export function registerUiDiffTool(server: McpServer, client: VisionClient): void {
  server.registerTool(
    "ui_diff_check",
    {
      title: "UI Diff Check",
      description:
        "Compare two UI screenshots ('before' vs 'after') to identify visual differences. " +
        "Accepts local file paths or URLs plus an optional description for context.",
      inputSchema: UiDiffSchema.shape,
    },
    async (args) => {
      const { image_before, image_after, description } = UiDiffSchema.parse(args);

      const [resultBefore, resultAfter] = await Promise.all([
        loadImageAsBase64(image_before).catch(
          (err: unknown) => { throw new Error(`Failed to load 'before' image (${image_before}): ${err instanceof Error ? err.message : err}`); },
        ),
        loadImageAsBase64(image_after).catch(
          (err: unknown) => { throw new Error(`Failed to load 'after' image (${image_after}): ${err instanceof Error ? err.message : err}`); },
        ),
      ]);

      const images: ImageInput[] = [
        { type: "base64", mimeType: resultBefore.mimeType, data: resultBefore.data },
        { type: "base64", mimeType: resultAfter.mimeType, data: resultAfter.data },
      ];

      try {
        const text = await client.analyze({ prompt: buildComparisonPrompt(description), images });
        return { content: [{ type: "text", text }] };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        safeLog(`ui_diff_check failed: ${message}`);
        return { content: [{ type: "text", text: `UI diff analysis failed: ${message}` }], isError: true };
      }
    },
  );
}
