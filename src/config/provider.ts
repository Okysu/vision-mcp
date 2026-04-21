import "dotenv/config";
import type { ProviderConfig, ImageDetail } from "../types/index.js";

const ALLOWED_IMAGE_DETAILS: ReadonlySet<ImageDetail> = new Set(["low", "high", "auto"]);
const DEFAULT_NATIVE_VIDEO_FPS = 2;

/**
 * Read a required environment variable. Throws if undefined or empty.
 */
function getRequiredEnvVar(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Read an optional environment variable with a fallback default.
 */
function getOptionalEnvVar(name: string, fallback: string): string {
  const value = process.env[name];
  return value !== undefined && value !== "" ? value : fallback;
}

/**
 * Parse an optional environment variable as a positive integer.
 * Throws if the value is not a valid positive integer.
 */
function parsePositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `Invalid environment variable ${name}: expected a positive integer, got "${raw}"`,
    );
  }
  return parsed;
}

/**
 * Parse an optional environment variable as a non-negative integer (allows 0).
 * Throws if the value is not a valid non-negative integer.
 */
function parseNonNegativeInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(
      `Invalid environment variable ${name}: expected a non-negative integer, got "${raw}"`,
    );
  }
  return parsed;
}

/**
 * Load, validate, and return a fully resolved ProviderConfig.
 *
 * Required env vars: VISION_API_BASE_URL, VISION_API_KEY, VISION_MODEL
 * Optional env vars (with defaults):
 *   VISION_SUPPORTS_NATIVE_VIDEO (default: false)
 *   VISION_MAX_IMAGES_PER_REQUEST (default: 10)
 *   VISION_IMAGE_DETAIL          (default: "auto")
 *   VISION_TIMEOUT               (default: 60000)
 *
 * @throws {Error} If a required env var is missing or an optional value is invalid.
 */
export function getProviderConfig(): ProviderConfig {
  const baseUrl = getRequiredEnvVar("VISION_API_BASE_URL");
  const apiKey = getRequiredEnvVar("VISION_API_KEY");
  const model = getRequiredEnvVar("VISION_MODEL");

  const supportsNativeVideo = getOptionalEnvVar("VISION_SUPPORTS_NATIVE_VIDEO", "false").toLowerCase() === "true";

  const maxImagesPerRequest = parsePositiveInt("VISION_MAX_IMAGES_PER_REQUEST", 10);

  const rawImageDetail = getOptionalEnvVar("VISION_IMAGE_DETAIL", "auto");
  if (!ALLOWED_IMAGE_DETAILS.has(rawImageDetail as ImageDetail)) {
    throw new Error(
      `Invalid VISION_IMAGE_DETAIL: "${rawImageDetail}". Allowed values: ${[...ALLOWED_IMAGE_DETAILS].join(", ")}`,
    );
  }
  const imageDetail = rawImageDetail as ImageDetail;

  const timeout = parseNonNegativeInt("VISION_TIMEOUT", 60000);
  const nativeVideoFps = parsePositiveFloatInRange(
    "VISION_NATIVE_VIDEO_FPS",
    DEFAULT_NATIVE_VIDEO_FPS,
    0.1,
    10,
  );

  return {
    baseUrl,
    apiKey,
    model,
    supportsNativeVideo,
    maxImagesPerRequest,
    imageDetail,
    timeout,
    nativeVideoFps,
  };
}

function parsePositiveFloatInRange(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }

  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(
      `Invalid environment variable ${name}: expected a number in range [${min}, ${max}], got "${raw}"`,
    );
  }

  return parsed;
}
