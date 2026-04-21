import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { VisionClient } from "../clients/vision-client.js";
import { getPrompt } from "../prompts/index.js";
import { loadImageAsBase64 } from "../utils/image.js";
import { createMcpError } from "../utils/errors.js";

const understandDiagramSchema = z.object({
  image: z.string().describe("Local file path, remote URL, or data URI of the technical diagram to interpret."),
  diagram_type: z
    .string()
    .optional()
    .describe('Optional hint about the diagram type (e.g. "UML", "ER", "architecture", "flowchart").'),
});

export function createUnderstandDiagramTool(
  server: McpServer,
  client: VisionClient,
): void {
  const promptTemplate = getPrompt("understand_technical_diagram");

  server.registerTool(
    "understand_technical_diagram",
    {
      title: "Understand Technical Diagram",
      description:
        "Interpret architecture diagrams, flowcharts, UML, ER diagrams, and similar technical visuals into structured text.",
      inputSchema: understandDiagramSchema.shape,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      try {
        const { image, diagram_type } = understandDiagramSchema.parse(args);
        const { mimeType, data } = await loadImageAsBase64(image);

        const userPrompt = diagram_type
          ? `The diagram is likely a "${diagram_type}" type.\n\n${promptTemplate.user}`
          : promptTemplate.user;

        const result = await client.analyze({
          prompt: userPrompt,
          systemPrompt: promptTemplate.system,
          images: [{ type: "base64", mimeType, data }],
          promptKey: "understand_technical_diagram",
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
