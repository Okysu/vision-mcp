import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { VisionClient } from "../clients/vision-client.js";
import { getPrompt } from "../prompts/index.js";
import { loadImageAsBase64 } from "../utils/image.js";
import { createMcpError } from "../utils/errors.js";

const extractTextSchema = z.object({
  image: z.string().describe("Local file path, remote URL, or data URI of the screenshot to extract text from."),
});

export function createExtractTextTool(
  server: McpServer,
  client: VisionClient,
): void {
  const promptTemplate = getPrompt("extract_text_from_screenshot");

  server.registerTool(
    "extract_text_from_screenshot",
    {
      title: "Extract Text From Screenshot",
      description:
        "Extract all visible text from a screenshot using OCR. Works well for code, terminal output, documents, and general screenshots.",
      inputSchema: extractTextSchema.shape,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      try {
        const { image } = extractTextSchema.parse(args);
        const { mimeType, data } = await loadImageAsBase64(image);

        const extractedText = await client.analyze({
          prompt: promptTemplate.user,
          systemPrompt: promptTemplate.system,
          images: [{ type: "base64", mimeType, data }],
        });

        return {
          content: [{ type: "text", text: extractedText }],
        };
      } catch (error: unknown) {
        return createMcpError(error instanceof Error ? error.message : String(error));
      }
    },
  );
}
