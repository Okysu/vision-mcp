import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { VisionClient } from "../clients/vision-client.js";
import { getPrompt } from "../prompts/index.js";
import { loadImageAsBase64 } from "../utils/image.js";
import { createMcpError } from "../utils/errors.js";

const imageAnalysisSchema = z.object({
  image: z.string().describe("Local file path, remote URL, or data URI of the image to analyze."),
  prompt: z
    .string()
    .optional()
    .describe("Optional analysis prompt. Defaults to the built-in general image analysis prompt."),
});

export function createImageAnalysisTool(
  server: McpServer,
  client: VisionClient,
): void {
  const promptTemplate = getPrompt("image_analysis");

  server.registerTool(
    "image_analysis",
    {
      title: "Image Analysis",
      description:
        "General-purpose image analysis for cases not covered by specialized tools. Accepts any image plus an optional custom prompt.",
      inputSchema: imageAnalysisSchema.shape,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      try {
        const { image, prompt } = imageAnalysisSchema.parse(args);
        const { mimeType, data } = await loadImageAsBase64(image);

        const result = await client.analyze({
          prompt: prompt ?? promptTemplate.user,
          systemPrompt: promptTemplate.system,
          images: [{ type: "base64", mimeType, data }],
          promptKey: "image_analysis",
        });

        return {
          content: [{ type: "text", text: result }],
        };
      } catch (error: unknown) {
        return createMcpError(error instanceof Error ? error.message : String(error));
      }
    },
  );
}
