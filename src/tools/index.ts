import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { VisionClient } from "../clients/vision-client.js";
import { createAnalyzeDataVizTool } from "./analyze-data-viz.js";
import { createDiagnoseErrorTool } from "./diagnose-error.js";
import { createExtractTextTool } from "./extract-text.js";
import { createImageAnalysisTool } from "./image-analysis.js";
import { createUnderstandDiagramTool } from "./understand-diagram.js";
import { registerUiDiffTool } from "./ui-diff.js";
import { registerUiToArtifactTool } from "./ui-to-artifact.js";
import { createVideoAnalysisTool } from "./video-analysis.js";

export interface RegisterVisionToolsOptions {
  client: VisionClient;
}

export function registerVisionTools(
  server: McpServer,
  options: RegisterVisionToolsOptions,
): void {
  const { client } = options;

  registerUiToArtifactTool(server, client);
  createExtractTextTool(server, client);
  createDiagnoseErrorTool(server, client);
  createUnderstandDiagramTool(server, client);
  createAnalyzeDataVizTool(server, client);
  registerUiDiffTool(server, client);
  createImageAnalysisTool(server, client);
  createVideoAnalysisTool(server, client);
}
