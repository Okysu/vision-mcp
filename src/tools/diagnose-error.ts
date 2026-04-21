import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { VisionClient } from "../clients/vision-client.js";
import { getPrompt } from "../prompts/index.js";
import { loadImageAsBase64 } from "../utils/image.js";
import { createMcpError } from "../utils/errors.js";

const diagnoseErrorSchema = z.object({
  image: z.string().describe("Local file path, remote URL, or data URI of the error screenshot to analyze."),
});

export function createDiagnoseErrorTool(
  server: McpServer,
  client: VisionClient,
): void {
  const promptTemplate = getPrompt("diagnose_error_screenshot");

  server.registerTool(
    "diagnose_error_screenshot",
    {
      title: "Diagnose Error Screenshot",
      description:
        "Analyze screenshots of error popups, stack traces, compiler messages, or logs and return structured diagnosis with likely fixes.",
      inputSchema: diagnoseErrorSchema.shape,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      try {
        const { image } = diagnoseErrorSchema.parse(args);
        const { mimeType, data } = await loadImageAsBase64(image);

        const result = await client.analyze({
          prompt: promptTemplate.user,
          systemPrompt: promptTemplate.system,
          images: [{ type: "base64", mimeType, data }],
          promptKey: "diagnose_error_screenshot",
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
