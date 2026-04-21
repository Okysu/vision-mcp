import { afterEach, describe, expect, it } from "vitest";

import { getProviderConfig } from "../src/config/provider.js";

const ORIGINAL_ENV = { ...process.env };

function resetEnv(): void {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.VISION_API_BASE_URL;
  delete process.env.VISION_API_KEY;
  delete process.env.VISION_MODEL;
  delete process.env.VISION_SUPPORTS_NATIVE_VIDEO;
  delete process.env.VISION_MAX_IMAGES_PER_REQUEST;
  delete process.env.VISION_IMAGE_DETAIL;
  delete process.env.VISION_TIMEOUT;
  delete process.env.VISION_NATIVE_VIDEO_FPS;
}

afterEach(() => {
  resetEnv();
});

describe("getProviderConfig", () => {
  it("reads required fields and applies defaults", () => {
    process.env.VISION_API_BASE_URL = "https://api.example.com";
    process.env.VISION_API_KEY = "test-key";
    process.env.VISION_MODEL = "vision-model";

    const config = getProviderConfig();

    expect(config).toEqual({
      baseUrl: "https://api.example.com",
      apiKey: "test-key",
      model: "vision-model",
      supportsNativeVideo: false,
      nativeVideoFps: 2,
      maxImagesPerRequest: 10,
      imageDetail: "auto",
      timeout: 60000,
    });
  });

  it("throws when required fields are missing", () => {
    expect(() => getProviderConfig()).toThrow(/VISION_API_BASE_URL/);
  });

  it("parses optional overrides", () => {
    process.env.VISION_API_BASE_URL = "https://api.example.com";
    process.env.VISION_API_KEY = "test-key";
    process.env.VISION_MODEL = "vision-model";
    process.env.VISION_SUPPORTS_NATIVE_VIDEO = "true";
    process.env.VISION_MAX_IMAGES_PER_REQUEST = "4";
    process.env.VISION_IMAGE_DETAIL = "high";
    process.env.VISION_TIMEOUT = "12345";
    process.env.VISION_NATIVE_VIDEO_FPS = "3.5";

    const config = getProviderConfig();

    expect(config.supportsNativeVideo).toBe(true);
    expect(config.maxImagesPerRequest).toBe(4);
    expect(config.imageDetail).toBe("high");
    expect(config.timeout).toBe(12345);
    expect(config.nativeVideoFps).toBe(3.5);
  });
});
