/**
 * Registers the `ui_to_artifact` MCP tool: converts a UI screenshot into
 * code, prompt, design spec, or natural-language description.
 *
 * Designed for coding agents that need to reverse-engineer interfaces from
 * visual input.
 */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import type { VisionClient } from "../clients/vision-client.js";
import { getPrompt, interpolatePrompt } from "../prompts/index.js";
import type { ToolResult } from "../types/index.js";
import { loadImageAsBase64 } from "../utils/image.js";

// ---------------------------------------------------------------------------
// Input schema
// ---------------------------------------------------------------------------

const inputSchema = {
  image: z
    .string()
    .min(1, "image is required")
    .describe(
      "Local file path or URL of the UI screenshot to convert into an artifact.",
    ),
  output_format: z
    .enum(["code", "prompt", "design_spec", "description"])
    .default("description")
    .optional()
    .describe(
      'Desired output format: "code" (front-end code), "prompt" (AI design prompt), "design_spec" (structured design spec), or "description" (natural-language description).',
    ),
  extra_prompt: z
    .string()
    .optional()
    .describe(
      "Additional natural-language instructions to incorporate into the analysis.",
    ),
};

const OUTPUT_FORMAT_LABELS: Record<string, string> = {
  code: "code — clean, production-ready front-end code (HTML/CSS or a popular framework)",
  prompt: "prompt — a detailed text-to-UI prompt for AI design tools",
  design_spec: "design spec — structured design specification (layout grid, color palette, typography scale, spacing system, component inventory, interaction notes)",
  description: "description — a clear, detailed natural-language description of the UI",
};

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

/**
 * Register the `ui_to_artifact` tool on the given MCP server instance.
 *
 * @param server - The MCP server to register the tool on.
 * @param client - A configured VisionClient for making API calls.
 */
export function registerUiToArtifactTool(
  server: McpServer,
  client: VisionClient,
): void {
  server.registerTool(
    "ui_to_artifact",
    {
      title: "UI to Artifact",
      description:
        "Convert a UI screenshot into code, a design prompt, a structured design spec, or a natural-language description. Ideal for coding agents that need to reverse-engineer interfaces.",
      inputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args): Promise<CallToolResult> => {
      try {
        const { image, output_format = "description", extra_prompt } = args;

        const result = await loadImageAsBase64(image);

        const tmpl = getPrompt("ui_to_artifact");
        const formatLabel =
          OUTPUT_FORMAT_LABELS[output_format] ?? OUTPUT_FORMAT_LABELS.description;

        let userPrompt = interpolatePrompt(tmpl.user, {
          output_format: formatLabel,
        });

        if (extra_prompt) {
          userPrompt += `\n\nAdditional context: ${extra_prompt}`;
        }

        const response = await client.analyze({
          prompt: userPrompt,
          images: [
            {
              type: "base64",
              mimeType: result.mimeType,
              data: result.data,
            },
          ],
          promptKey: "ui_to_artifact",
        });

        const toolResult: ToolResult = {
          content: [{ type: "text", text: response }],
        };
        return toolResult as CallToolResult;
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : String(error);
        const toolResult: ToolResult = {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
        return toolResult as CallToolResult;
      }
    },
  );
}
