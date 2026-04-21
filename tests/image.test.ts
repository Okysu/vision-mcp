import { afterEach, describe, expect, it, vi } from "vitest";
import { promises as fs } from "node:fs";

import {
  detectMimeType,
  isUrl,
  loadImageAsBase64,
  parseDataUri,
} from "../src/utils/image.js";

vi.mock("node:fs", async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...actual,
    existsSync: vi.fn(() => true),
    promises: {
      ...actual.promises,
      readFile: vi.fn(),
    },
  };
});

const mockedReadFile = vi.mocked(fs.readFile);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("image utils", () => {
  it("detects urls", () => {
    expect(isUrl("https://example.com/image.png")).toBe(true);
    expect(isUrl("data:image/png;base64,abcd")).toBe(true);
    expect(isUrl("./local.png")).toBe(false);
  });

  it("parses data uris", () => {
    expect(parseDataUri("data:image/png;base64,abcd")).toEqual({
      mimeType: "image/png",
      data: "abcd",
    });
  });

  it("detects mime type from extension", () => {
    expect(detectMimeType("chart.png")).toBe("image/png");
    expect(detectMimeType("photo.jpeg")).toBe("image/jpeg");
  });

  it("loads local images as base64", async () => {
    mockedReadFile.mockResolvedValue(Buffer.from("hello"));

    await expect(loadImageAsBase64("./sample.png")).resolves.toEqual({
      mimeType: "image/png",
      data: Buffer.from("hello").toString("base64"),
    });
  });

  it("loads remote images as base64", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: {
          get: vi.fn().mockReturnValue("image/png"),
        },
        arrayBuffer: vi.fn().mockResolvedValue(Uint8Array.from([1, 2, 3]).buffer),
      }),
    );

    await expect(loadImageAsBase64("https://example.com/demo.png")).resolves.toEqual({
      mimeType: "image/png",
      data: Buffer.from([1, 2, 3]).toString("base64"),
    });
  });
});
