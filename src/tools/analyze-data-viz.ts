import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { VisionClient } from "../clients/vision-client.js";
import { getPrompt } from "../prompts/index.js";
import { loadImageAsBase64 } from "../utils/image.js";
import { createMcpError } from "../utils/errors.js";

const analyzeDataVizSchema = z.object({
  image: z.string().describe("Local file path, remote URL, or data URI of the data visualization image to analyze."),
});

export function createAnalyzeDataVizTool(
  server: McpServer,
  client: VisionClient,
): void {
  const promptTemplate = getPrompt("analyze_data_visualization");

  server.registerTool(
    "analyze_data_visualization",
    {
      title: "Analyze Data Visualization",
      description:
        "Analyze charts, graphs, dashboards, and data visualizations to extract trends, anomalies, and business insights.",
      inputSchema: analyzeDataVizSchema.shape,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      try {
        const { image } = analyzeDataVizSchema.parse(args);
        const { mimeType, data } = await loadImageAsBase64(image);

        const result = await client.analyze({
          prompt: promptTemplate.user,
          systemPrompt: promptTemplate.system,
          images: [{ type: "base64", mimeType, data }],
          promptKey: "analyze_data_visualization",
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
