import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { VisionClient } from "../clients/vision-client.js";
import { getPrompt } from "../prompts/index.js";
import { extractVideoFrames, loadLocalVideoAsBase64 } from "../utils/video.js";
import { createMcpError } from "../utils/errors.js";

const videoAnalysisSchema = z.object({
  video: z.string().describe("Local file path to the video file to analyze."),
  prompt: z
    .string()
    .optional()
    .describe("Optional analysis prompt or question about the video content."),
});

export function createVideoAnalysisTool(
  server: McpServer,
  client: VisionClient,
): void {
  const promptTemplate = getPrompt("video_analysis");

  server.registerTool(
    "video_analysis",
    {
      title: "Video Analysis",
      description:
        "Analyze a local video file. If the configured provider supports native video input, send the video directly as video_url; otherwise fall back to key-frame extraction.",
      inputSchema: videoAnalysisSchema.shape,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      try {
        const { video, prompt } = videoAnalysisSchema.parse(args);

        const userPrompt = prompt ?? promptTemplate.user;

        if (client.supportsNativeVideo) {
          const nativeVideo = await loadLocalVideoAsBase64(video);
          const analysisText = await client.analyze({
            prompt: userPrompt,
            systemPrompt: promptTemplate.system,
            videos: [
              {
                type: "base64",
                mimeType: nativeVideo.mimeType,
                data: nativeVideo.data,
                fps: client.nativeVideoFps,
              },
            ],
            promptKey: "video_analysis",
          });

          return {
            content: [{ type: "text", text: analysisText }],
          };
        }

        const frames = await extractVideoFrames(video, 3);
        const analysisText = await client.analyze({
          prompt: `These are representative key frames extracted from a video. ${userPrompt}`,
          systemPrompt: promptTemplate.system,
          images: frames.map((frame) => ({
            type: "base64" as const,
            mimeType: frame.mimeType,
            data: frame.data,
          })),
          promptKey: "video_analysis",
        });

        return {
          content: [{ type: "text", text: analysisText }],
        };
      } catch (error: unknown) {
        return createMcpError(error instanceof Error ? error.message : String(error));
      }
    },
  );
}
