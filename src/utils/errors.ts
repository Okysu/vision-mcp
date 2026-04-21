/**
 * Error handling utilities for vision-mcp.
 *
 * Provides reusable helpers for:
 * - Creating consistent MCP error responses
 * - Safely executing async tool handlers / provider calls
 * - Logging to stderr while redacting sensitive data (API keys, Bearer tokens)
 */

import { ToolResult } from "../types/index.js";

// ---------------------------------------------------------------------------
// MCP error response helpers
// ---------------------------------------------------------------------------

/**
 * Create a standardized MCP error response.
 *
 * @param message - Human-readable error description
 * @param isError - Whether this result represents an error (default: true)
 * @returns A ToolResult with isError flag set and the message as text content
 */
export function createMcpError(message: string, isError: boolean = true): ToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError,
  };
}

/**
 * Convert a caught error (or unknown value) into a ToolResult.
 *
 * Handles Error instances, string throws, and unexpected types gracefully.
 *
 * @param error - The caught exception or thrown value
 * @returns A ToolResult with the error message and isError: true
 */
export function toMcpError(error: unknown): ToolResult {
  if (error instanceof Error) {
    return createMcpError(error.message);
  }
  if (typeof error === "string") {
    return createMcpError(error);
  }
  return createMcpError("An unexpected error occurred");
}

// ---------------------------------------------------------------------------
// Safe async execution wrapper
// ---------------------------------------------------------------------------

/**
 * Wrap an async function and automatically convert thrown errors into MCP
 * error responses instead of letting them bubble up.
 *
 * Useful for tool handlers where every return must be a ToolResult.
 *
 * @param fn - Async function that returns a ToolResult or other value
 * @returns Another async function with identical signature that never throws
 */
export function safeExec<TArgs extends unknown[]>(
  fn: (...args: TArgs) => Promise<ToolResult>,
): (...args: TArgs) => Promise<ToolResult> {
  return async (...args: TArgs): Promise<ToolResult> => {
    try {
      return await fn(...args);
    } catch (error) {
      safeLog(`safeExec caught error in ${fn.name}: ${String(error)}`);
      return toMcpError(error);
    }
  };
}

// ---------------------------------------------------------------------------
// Safe logging helpers
// ---------------------------------------------------------------------------

/** Patterns that indicate a secret or credential in log output. */
const SECRET_PATTERNS: RegExp[] = [
  // API keys (e.g., sk-abc..., key-xxx)
  /(sk-[A-Za-z0-9]{20,})/gi,
  // Bearer tokens (JWT or opaque)
  /(Bearer\s+[A-Za-z0-9\-._~+\/]+=*)/gi,
  // Generic long hex/b64 tokens that look like secrets
  /([A-Za-z0-9]{40,})/g,
];

/**
 * Redact obvious secrets from a string to prevent accidental credential
 * leakage in logs.
 *
 * @param message - The raw log message
 * @returns The message with secrets replaced by "[REDACTED]"
 */
export function redactSecrets(message: string): string {
  let result = message;
  for (const pattern of SECRET_PATTERNS) {
    result = result.replace(pattern, "[REDACTED]");
  }
  return result;
}

/**
 * Safe logging function that writes to stderr with automatic secret redaction.
 *
 * Unlike console.error / process.stderr.write directly, this ensures that
 * API keys, Bearer tokens, and similar credentials are never printed in
 * plaintext.
 *
 * @param message - The log message (secrets will be redacted automatically)
 * @param args - Optional additional values (also stringified and redacted)
 */
export function safeLog(message: string, ...args: unknown[]): void {
  const redactedMessage = redactSecrets(message);
  const redactedArgs = args.map((arg) => redactSecrets(String(arg)));
  process.stderr.write(`[vision-mcp] ${redactedMessage}`);
  if (redactedArgs.length > 0) {
    process.stderr.write(` ${redactedArgs.join(" ")}`);
  }
  process.stderr.write("\n");
}
