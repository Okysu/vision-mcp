/**
 * Video frame extraction utility for vision-mcp.
 *
 * Extracts key frames (first, middle, last) from local video files
 * for fallback analysis when native video input is unavailable.
 *
 * Uses `ffmpeg` via child_process (no npm dependency). Gracefully fails
 * with a clear actionable error when ffmpeg is not installed.
 */

import { execFile } from "node:child_process";
import { existsSync, promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { extname, isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";

import {
  VideoFrame,
  VideoLoadResult,
} from "../types/index.js";

const execFileAsync = promisify(execFile);

// ---------------------------------------------------------------------------
// FFmpeg availability
// ---------------------------------------------------------------------------

/** Cached result of ffmpeg availability check. */
let cachedFfmpegAvailable: boolean | null = null;

/**
 * Check if the `ffmpeg` binary is available on the system PATH.
 * Uses a simple `ffmpeg -version` probe; result is cached after first call.
 */
async function isFfmpegAvailable(): Promise<boolean> {
  if (cachedFfmpegAvailable !== null) {
    return cachedFfmpegAvailable;
  }

  try {
    const { execPath } = process;
    await execFileAsync("ffmpeg", ["-version"], { timeout: 5000 });
    cachedFfmpegAvailable = true;
    return true;
  } catch {
    cachedFfmpegAvailable = false;
    return false;
  }
}

// ---------------------------------------------------------------------------
// Prechecks
// ---------------------------------------------------------------------------

/** Default max file size: 8 MB. */
const DEFAULT_MAX_SIZE_BYTES = 8 * 1024 * 1024;

/** Default max frames to extract. */
const DEFAULT_MAX_FRAMES = 3;
const DEFAULT_NATIVE_VIDEO_MAX_BASE64_BYTES = 10 * 1024 * 1024;

const VIDEO_EXTENSION_TO_MIME: ReadonlyMap<string, string> = new Map([
  [".mp4", "video/mp4"],
  [".mov", "video/quicktime"],
  [".m4v", "video/x-m4v"],
  [".avi", "video/x-msvideo"],
  [".mkv", "video/x-matroska"],
  [".flv", "video/x-flv"],
  [".wmv", "video/x-ms-wmv"],
  [".webm", "video/webm"],
]);

/**
 * Compute seek timestamps for evenly-spaced frames across the video duration.
 *
 * Strategy: first frame at ~0%, middle at ~50%, last at ~95% (to avoid
 * the actual end-of-file which may have padding/trailing frames).
 */
function computeTimestamps(
  durationSeconds: number,
  maxFrames: number,
): number[] {
  if (maxFrames === 1) return [0];
  if (maxFrames === 2) return [0, durationSeconds * 0.95];

  const timestamps: number[] = [];
  for (let i = 0; i < maxFrames; i++) {
    if (i === 0) {
      // First frame: at the very start
      timestamps.push(0);
    } else if (i === maxFrames - 1) {
      // Last frame: near the end (avoid EOF padding)
      timestamps.push(durationSeconds * 0.95);
    } else {
      // Middle frames: evenly spaced
      const fraction = i / (maxFrames - 1);
      timestamps.push(durationSeconds * fraction * 0.95);
    }
  }
  return timestamps;
}

/**
 * Parse the duration of a video file using `ffprobe`.
 * Returns duration in seconds.
 */
async function getVideoDuration(videoPath: string): Promise<number> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      videoPath,
    ],
    { timeout: 10_000 },
  );

  const duration = parseFloat(stdout.trim());
  if (isNaN(duration) || duration <= 0) {
    throw new Error(
      `Unable to determine video duration from "${videoPath}". The file may not be a valid video.`,
    );
  }
  return duration;
}

// ---------------------------------------------------------------------------
// Temp file helpers
// ---------------------------------------------------------------------------

/**
 * Generate a unique temporary file path with the given extension.
 */
function tmpPath(ext: string): string {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return join(tmpdir(), `vision-mcp-${id}${ext}`);
}

export function detectVideoMimeType(videoPath: string): string {
  const extension = extname(videoPath).toLowerCase();
  return VIDEO_EXTENSION_TO_MIME.get(extension) ?? "video/mp4";
}

export async function loadLocalVideoAsBase64(
  videoPath: string,
  maxBase64Bytes: number = DEFAULT_NATIVE_VIDEO_MAX_BASE64_BYTES,
): Promise<VideoLoadResult> {
  const resolvedPath = isAbsolute(videoPath) ? videoPath : resolve(videoPath);

  if (!existsSync(resolvedPath)) {
    throw new Error(`Video file not found: "${resolvedPath}"`);
  }

  const buffer = await fs.readFile(resolvedPath);
  if (buffer.length === 0) {
    throw new Error(`Video file is empty: "${resolvedPath}"`);
  }

  const data = buffer.toString("base64");
  const base64Bytes = Buffer.byteLength(data, "utf8");
  if (base64Bytes > maxBase64Bytes) {
    const limitMb = (maxBase64Bytes / (1024 * 1024)).toFixed(1);
    const actualMb = (base64Bytes / (1024 * 1024)).toFixed(2);
    throw new Error(
      `Base64-encoded video exceeds maximum size limit (${limitMb} MB). Encoded size: ${actualMb} MB.`,
    );
  }

  return {
    mimeType: detectVideoMimeType(resolvedPath),
    data,
    sizeBytes: buffer.length,
    base64Bytes,
  };
}

// ---------------------------------------------------------------------------
// Main extraction
// ---------------------------------------------------------------------------

/**
 * Extract key frames from a local video file.
 *
 * Uses ffmpeg (must be installed and on PATH) to extract evenly-spaced frames
 * — by default: first, middle, and last — as JPEG images encoded in base64.
 *
 * @param videoPath - Absolute or relative path to the local video file.
 * @param maxFrames - Maximum number of frames to extract (default: 3).
 * @param maxSizeBytes - Maximum file size in bytes before rejection (default: 8 MB).
 * @returns Array of `VideoFrame` objects with `index`, `mimeType`, and `data`.
 * @throws If the file does not exist, exceeds the size limit, ffmpeg is not
 *         installed, or the video format is unsupported.
 */
export async function extractVideoFrames(
  videoPath: string,
  maxFrames: number = DEFAULT_MAX_FRAMES,
  maxSizeBytes: number = DEFAULT_MAX_SIZE_BYTES,
): Promise<VideoFrame[]> {
  // --- FFmpeg preflight ---
  const ffmpegOk = await isFfmpegAvailable();
  if (!ffmpegOk) {
    throw new Error(
      "ffmpeg is not installed or not found on PATH. " +
        "Video frame extraction requires ffmpeg. " +
        "Install it from https://ffmpeg.org/download.html and ensure it is on your system PATH.",
    );
  }

  // --- File existence check ---
  let stats: { size: number };
  try {
    stats = await fs.stat(videoPath);
  } catch {
    throw new Error(`Video file not found: "${videoPath}". Please provide a valid local file path.`);
  }

  // --- File size check ---
  if (stats.size > maxSizeBytes) {
    const maxSizeMB = (maxSizeBytes / (1024 * 1024)).toFixed(1);
    const actualSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
    throw new Error(
      `Video file exceeds maximum size limit (${maxSizeMB} MB). ` +
        `File size: ${actualSizeMB} MB. ` +
        "Please provide a smaller video file or increase the maxSizeBytes parameter.",
    );
  }

  // --- Clamp max frames ---
  const clampedMaxFrames = Math.max(1, Math.min(maxFrames, 32));

  // --- Get video duration ---
  let duration: number;
  try {
    duration = await getVideoDuration(videoPath);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to read video duration: ${message}. ` +
        "The file may be corrupted, not a valid video, or ffprobe is not available.",
    );
  }

  // --- Compute seek timestamps ---
  const timestamps = computeTimestamps(duration, clampedMaxFrames);

  // --- Extract frames ---
  const frames: VideoFrame[] = [];

  for (let i = 0; i < timestamps.length; i++) {
    const timestamp = timestamps[i];
    const tmpFile = tmpPath(".jpg");

    try {
      await execFileAsync("ffmpeg", [
        "-ss",
        String(timestamp),
        "-i",
        videoPath,
        "-vframes",
        "1",
        "-q:v",
        "2",
        "-f",
        "image2",
        tmpFile,
      ], { timeout: 15_000 });

      // Read the extracted frame
      const buffer = await fs.readFile(tmpFile);
      const base64 = buffer.toString("base64");

      frames.push({
        index: i,
        mimeType: "image/jpeg",
        data: base64,
      });
    } catch (err: unknown) {
      // Clean up temp file on failure
      try {
        await fs.unlink(tmpFile);
      } catch {
        // Ignore cleanup errors
      }

      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Failed to extract frame at ${timestamp}s: ${message}. ` +
          "The video format may not be supported or ffmpeg encountered an error.",
      );
    } finally {
      // Best-effort cleanup
      try {
        await fs.unlink(tmpFile);
      } catch {
        // Already cleaned up or doesn't exist
      }
    }
  }

  if (frames.length === 0) {
    throw new Error(
      "No frames could be extracted from the video. The file may be empty or corrupted.",
    );
  }

  return frames;
}
