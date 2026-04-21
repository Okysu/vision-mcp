import { beforeEach, describe, expect, it, vi } from "vitest";

import { registerVisionTools } from "../src/tools/index.js";
import { createExtractTextTool } from "../src/tools/extract-text.js";
import { createAnalyzeDataVizTool } from "../src/tools/analyze-data-viz.js";
import { createVideoAnalysisTool } from "../src/tools/video-analysis.js";
import { safeExec } from "../src/utils/errors.js";

const { loadImageAsBase64Mock, extractVideoFramesMock, loadLocalVideoAsBase64Mock } = vi.hoisted(() => ({
  loadImageAsBase64Mock: vi.fn(),
  extractVideoFramesMock: vi.fn(),
  loadLocalVideoAsBase64Mock: vi.fn(),
}));

vi.mock("../src/utils/image.js", () => ({
  loadImageAsBase64: loadImageAsBase64Mock,
}));

vi.mock("../src/utils/video.js", () => ({
  extractVideoFrames: extractVideoFramesMock,
  loadLocalVideoAsBase64: loadLocalVideoAsBase64Mock,
}));

function createServerStub() {
  const tools = new Map<string, { config: Record<string, unknown>; handler: (args: unknown) => Promise<unknown> | unknown }>();

  return {
    tools,
    registerTool: vi.fn((name: string, config: Record<string, unknown>, handler: (args: unknown) => Promise<unknown> | unknown) => {
      tools.set(name, { config, handler });
      return { name, config, handler };
    }),
  };
}

function createClientStub() {
  return {
    analyze: vi.fn(),
    supportsNativeVideo: false,
    nativeVideoFps: 2,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("tool helpers", () => {
  it("safeExec wraps successful results", async () => {
    const wrapped = safeExec(async (name: string) => ({
      content: [{ type: "text" as const, text: `hello ${name}` }],
    }));

    await expect(wrapped("vision")).resolves.toEqual({
      content: [{ type: "text", text: "hello vision" }],
    });
  });

  it("safeExec converts thrown errors to MCP tool results", async () => {
    const wrapped = safeExec(async () => {
      throw new Error("boom");
    });

    await expect(wrapped()).resolves.toEqual({
      content: [{ type: "text", text: "boom" }],
      isError: true,
    });
  });
});

describe("tool registration", () => {
  it("registerVisionTools registers all 8 tools", () => {
    const server = createServerStub();
    const client = createClientStub();

    registerVisionTools(server as never, { client: client as never });

    expect(server.registerTool).toHaveBeenCalledTimes(8);
    expect([...server.tools.keys()]).toEqual([
      "ui_to_artifact",
      "extract_text_from_screenshot",
      "diagnose_error_screenshot",
      "understand_technical_diagram",
      "analyze_data_visualization",
      "ui_diff_check",
      "image_analysis",
      "video_analysis",
    ]);
  });
});

describe("individual tools", () => {
  it("extract_text_from_screenshot returns analyzed text on success", async () => {
    const server = createServerStub();
    const client = createClientStub();
    loadImageAsBase64Mock.mockResolvedValue({
      mimeType: "image/png",
      data: "ZmFrZQ==",
    });
    client.analyze.mockResolvedValue("recognized text");

    createExtractTextTool(server as never, client as never);
    const tool = server.tools.get("extract_text_from_screenshot");

    const result = await tool?.handler({ image: "./shot.png" });

    expect(loadImageAsBase64Mock).toHaveBeenCalledWith("./shot.png");
    expect(client.analyze).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      content: [{ type: "text", text: "recognized text" }],
    });
  });

  it("extract_text_from_screenshot returns MCP error when image loading fails", async () => {
    const server = createServerStub();
    const client = createClientStub();
    loadImageAsBase64Mock.mockRejectedValue(new Error("missing file"));

    createExtractTextTool(server as never, client as never);
    const tool = server.tools.get("extract_text_from_screenshot");

    const result = await tool?.handler({ image: "./missing.png" });

    expect(result).toEqual({
      content: [{ type: "text", text: "missing file" }],
      isError: true,
    });
  });

  it("analyze_data_visualization returns analyzed text on success", async () => {
    const server = createServerStub();
    const client = createClientStub();
    loadImageAsBase64Mock.mockResolvedValue({
      mimeType: "image/png",
      data: "Y2hhcnQ=",
    });
    client.analyze.mockResolvedValue("trend summary");

    createAnalyzeDataVizTool(server as never, client as never);
    const tool = server.tools.get("analyze_data_visualization");

    const result = await tool?.handler({ image: "./chart.png" });

    expect(result).toEqual({
      content: [{ type: "text", text: "trend summary" }],
    });
  });

  it("analyze_data_visualization returns MCP error when client analysis fails", async () => {
    const server = createServerStub();
    const client = createClientStub();
    loadImageAsBase64Mock.mockResolvedValue({
      mimeType: "image/png",
      data: "Y2hhcnQ=",
    });
    client.analyze.mockRejectedValue(new Error("provider failure"));

    createAnalyzeDataVizTool(server as never, client as never);
    const tool = server.tools.get("analyze_data_visualization");

    const result = await tool?.handler({ image: "./chart.png" });

    expect(result).toEqual({
      content: [{ type: "text", text: "provider failure" }],
      isError: true,
    });
  });

  it("video_analysis uses native video_url path when provider supports native video", async () => {
    const server = createServerStub();
    const client = createClientStub();
    client.supportsNativeVideo = true;
    client.nativeVideoFps = 2;
    loadLocalVideoAsBase64Mock.mockResolvedValue({
      mimeType: "video/mp4",
      data: "dmlkZW8=",
      sizeBytes: 1024,
      base64Bytes: 2048,
    });
    client.analyze.mockResolvedValue("native video result");

    createVideoAnalysisTool(server as never, client as never);
    const tool = server.tools.get("video_analysis");

    const result = await tool?.handler({ video: "./demo.mp4" });

    expect(loadLocalVideoAsBase64Mock).toHaveBeenCalledWith("./demo.mp4");
    expect(extractVideoFramesMock).not.toHaveBeenCalled();
    expect(client.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        videos: [
          {
            type: "base64",
            mimeType: "video/mp4",
            data: "dmlkZW8=",
            fps: 2,
          },
        ],
      }),
    );
    expect(result).toEqual({
      content: [{ type: "text", text: "native video result" }],
    });
  });

  it("video_analysis falls back to key frames when native video is disabled", async () => {
    const server = createServerStub();
    const client = createClientStub();
    extractVideoFramesMock.mockResolvedValue([
      { index: 0, mimeType: "image/jpeg", data: "frame-a" },
      { index: 1, mimeType: "image/jpeg", data: "frame-b" },
      { index: 2, mimeType: "image/jpeg", data: "frame-c" },
    ]);
    client.analyze.mockResolvedValue("fallback result");

    createVideoAnalysisTool(server as never, client as never);
    const tool = server.tools.get("video_analysis");

    const result = await tool?.handler({ video: "./demo.mp4", prompt: "summarize it" });

    expect(loadLocalVideoAsBase64Mock).not.toHaveBeenCalled();
    expect(extractVideoFramesMock).toHaveBeenCalledWith("./demo.mp4", 3);
    expect(client.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        images: [
          { type: "base64", mimeType: "image/jpeg", data: "frame-a" },
          { type: "base64", mimeType: "image/jpeg", data: "frame-b" },
          { type: "base64", mimeType: "image/jpeg", data: "frame-c" },
        ],
        promptKey: "video_analysis",
      }),
    );
    expect(result).toEqual({
      content: [{ type: "text", text: "fallback result" }],
    });
  });
});
