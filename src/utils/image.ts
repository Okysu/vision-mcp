/**
 * Image loading and processing utilities for vision-mcp.
 *
 * Provides a unified entry point for ingesting images from both local
 * filesystem paths and remote URLs. Returns base64-encoded data with
 * detected MIME types, ready for use in MCP tool handlers and the
 * VisionClient.
 *
 * Supported inputs:
 *   - Local file paths (absolute or relative)
 *   - Remote HTTP/HTTPS URLs
 *
 * Supported MIME type detection:
 *   - File extension mapping (.png, .jpg, .jpeg, .gif, .webp, .svg, .bmp, .ico, .tiff)
 *   - HTTP Content-Type header (for remote URLs)
 *   - Fallback to "application/octet-stream" if undetectable
 */

import { existsSync, promises as fs } from "fs";
import { extname, isAbsolute, resolve } from "path";
import { fileURLToPath } from "url";
import { ImageLoadResult } from "../types/index.js";
import { safeLog } from "./errors.js";

// ---------------------------------------------------------------------------
// MIME type detection
// ---------------------------------------------------------------------------

/** Mapping from file extension to MIME type for common image formats. */
const EXTENSION_TO_MIME: ReadonlyMap<string, string> = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"],
  [".bmp", "image/bmp"],
  [".ico", "image/x-icon"],
  [".tiff", "image/tiff"],
  [".tif", "image/tiff"],
  [".avif", "image/avif"],
]);

/** Known image MIME type prefixes for Content-Type validation. */
const IMAGE_MIME_PREFIXES = ["image/"];

/** Default MIME type when detection fails. */
const DEFAULT_MIME_TYPE = "application/octet-stream";

/**
 * Detect the MIME type of an image from its file extension or HTTP Content-Type header.
 *
 * Priority:
 * 1. Content-Type header (if provided and valid)
 * 2. File extension lookup (from URL path or local file extension)
 * 3. Default fallback
 *
 * @param filePathOrUrl - Local file path or URL string
 * @param contentType - Optional HTTP Content-Type header value
 * @returns Detected MIME type string
 */
export function detectMimeType(
  filePathOrUrl: string,
  contentType?: string,
): string {
  // 1. Validate Content-Type header if provided
  if (contentType) {
    // Strip charset and other parameters (e.g., "image/png; charset=utf-8")
    const cleanContentType = contentType.split(";")[0].trim().toLowerCase();
    if (
      IMAGE_MIME_PREFIXES.some((prefix) => cleanContentType.startsWith(prefix))
    ) {
      return cleanContentType;
    }
  }

  // 2. Detect from file extension
  // Handle URLs by extracting pathname, handle local files by using extname
  let extension: string;
  try {
    if (isUrl(filePathOrUrl)) {
      const parsedUrl = new URL(filePathOrUrl);
      extension = extname(parsedUrl.pathname);
    } else {
      extension = extname(filePathOrUrl);
    }
  } catch {
    extension = extname(filePathOrUrl);
  }

  const mimeType = EXTENSION_TO_MIME.get(extension.toLowerCase());
  return mimeType ?? DEFAULT_MIME_TYPE;
}

// ---------------------------------------------------------------------------
// URL detection
// ---------------------------------------------------------------------------

/**
 * Determine whether a string is a valid HTTP/HTTPS URL.
 *
 * Handles data URIs as URLs as well (they are passed through to the API
 * directly without fetching).
 *
 * @param input - String to check
 * @returns True if the input is a valid URL
 */
export function isUrl(input: string): boolean {
  try {
    const url = new URL(input);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "data:";
  } catch {
    return false;
  }
}

/**
 * Check if input is a data URI.
 *
 * @param input - String to check
 * @returns True if the input is a data URI
 */
export function isDataUri(input: string): boolean {
  try {
    const url = new URL(input);
    return url.protocol === "data:";
  } catch {
    return false;
  }
}

/**
 * Parse a data URI and extract MIME type and base64 data.
 *
 * @param dataUri - Data URI string (e.g., "data:image/png;base64,iVBOR...")
 * @returns ImageLoadResult with mimeType and data
 * @throws Error if the data URI is malformed or not base64-encoded
 */
export function parseDataUri(dataUri: string): ImageLoadResult {
  const match = dataUri.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error(
      `Invalid data URI format. Expected "data:<mime-type>;base64,<data>". Got: ${dataUri.slice(0, 50)}...`,
    );
  }

  const mimeType = match[1];
  const data = match[2];

  if (!IMAGE_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))) {
    throw new Error(
      `Data URI is not an image. MIME type: "${mimeType}". Expected an "image/*" type.`,
    );
  }

  if (data.length === 0) {
    throw new Error("Data URI contains empty image data.");
  }

  return { mimeType, data };
}

// ---------------------------------------------------------------------------
// Local file loading
// ---------------------------------------------------------------------------

/**
 * Load a local image file and return its base64-encoded data with MIME type.
 *
 * @param filePath - Absolute or relative path to the image file
 * @returns Promise resolving to ImageLoadResult
 * @throws Error if file does not exist, is not readable, or has no content
 */
export async function loadLocalImage(filePath: string): Promise<ImageLoadResult> {
  // Resolve relative paths to absolute
  const resolvedPath = isAbsolute(filePath) ? filePath : resolve(filePath);

  // Check file existence
  if (!existsSync(resolvedPath)) {
    throw new Error(`Image file not found: "${resolvedPath}"`);
  }

  // Read file asynchronously
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(resolvedPath);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to read image file "${resolvedPath}": ${message}`);
  }

  // Check for empty file
  if (buffer.length === 0) {
    throw new Error(`Image file is empty: "${resolvedPath}"`);
  }

  // Detect MIME type from extension
  const mimeType = detectMimeType(resolvedPath);

  // Encode to base64
  const data = buffer.toString("base64");

  return { mimeType, data };
}

// ---------------------------------------------------------------------------
// Remote URL loading
// ---------------------------------------------------------------------------

/** Default timeout for fetching remote images (15 seconds). */
const FETCH_TIMEOUT_MS = 15000;

/**
 * Fetch a remote image from an HTTP/HTTPS URL and return its base64-encoded data with MIME type.
 *
 * @param url - HTTP or HTTPS URL pointing to the image
 * @returns Promise resolving to ImageLoadResult
 * @throws Error if the fetch fails, response is not an image, or body is empty
 */
export async function loadRemoteImage(url: string): Promise<ImageLoadResult> {
  let response: Response;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        // Some servers block requests without a User-Agent
        "User-Agent": "vision-mcp/1.0.0",
      },
    });

    clearTimeout(timeoutId);
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(
        `Request timed out after ${FETCH_TIMEOUT_MS}ms while fetching: "${url}"`,
      );
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to fetch image from "${url}": ${message}`);
  }

  // Check HTTP status
  if (!response.ok) {
    throw new Error(
      `Failed to fetch image from "${url}": HTTP ${response.status} ${response.statusText}`,
    );
  }

  // Get Content-Type header for MIME detection
  const contentType = response.headers.get("content-type") ?? undefined;

  // Read response body as ArrayBuffer
  let arrayBuffer: ArrayBuffer;
  try {
    arrayBuffer = await response.arrayBuffer();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to read response body from "${url}": ${message}`,
    );
  }

  // Check for empty body
  if (arrayBuffer.byteLength === 0) {
    throw new Error(
      `Received empty response body from "${url}". The URL may not point to a valid image.`,
    );
  }

  // Detect MIME type (prefer Content-Type header, fallback to extension)
  const mimeType = detectMimeType(url, contentType);

  // Detect non-image content-type from server
  if (
    contentType &&
    !IMAGE_MIME_PREFIXES.some((prefix) =>
      contentType.toLowerCase().split(";")[0].trim().startsWith(prefix),
    ) &&
    detectMimeType(url) === DEFAULT_MIME_TYPE
  ) {
    // Server explicitly returned non-image content type and we can't determine from extension
    safeLog(
      `Warning: Server returned Content-Type "${contentType}" for "${url}". ` +
        `Proceeding with detected MIME type "${mimeType}".`,
    );
  }

  // Convert to base64
  const buffer = Buffer.from(arrayBuffer);
  const data = buffer.toString("base64");

  return { mimeType, data };
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Unified image loading function that handles local file paths, remote URLs,
 * and data URIs. Returns base64-encoded image data with detected MIME type.
 *
 * This is the main ingestion point for all MCP image tools and the VisionClient.
 *
 * Supported input formats:
 *   - Local file paths: "/path/to/image.png", "./relative/image.jpg"
 *   - Remote URLs: "https://example.com/image.png"
 *   - Data URIs: "data:image/png;base64,iVBOR..."
 *
 * Use cases: screenshots, documents, charts, error dialogs, general UI images,
 * technical diagrams, data visualizations.
 *
 * @param pathOrUrl - Local file path, remote URL, or data URI
 * @returns Promise resolving to ImageLoadResult with mimeType and base64 data
 * @throws Error with clear message for:
 *   - Missing local files
 *   - Unreadable files or network failures
 *   - Non-image content
 *   - Empty files or response bodies
 *   - Malformed input
 */
export async function loadImageAsBase64(pathOrUrl: string): Promise<ImageLoadResult> {
  // Validate input
  if (!pathOrUrl || typeof pathOrUrl !== "string" || pathOrUrl.trim().length === 0) {
    throw new Error(
      "image input is required. Provide a valid local file path, remote URL, or data URI.",
    );
  }

  const trimmedInput = pathOrUrl.trim();

  // Handle data URIs directly (no fetching or file reading needed)
  if (isDataUri(trimmedInput)) {
    return parseDataUri(trimmedInput);
  }

  // Handle remote URLs
  if (isUrl(trimmedInput)) {
    return loadRemoteImage(trimmedInput);
  }

  // Handle local file paths
  return loadLocalImage(trimmedInput);
}
