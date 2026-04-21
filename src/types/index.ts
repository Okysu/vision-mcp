/**
 * Shared type definitions for vision-mcp.
 *
 * These types provide type safety across all modules:
 * - Provider configuration
 * - Image/video input handling
 * - MCP tool results
 * - OpenAI-compatible API request/response shapes
 * - Video frame extraction
 */

// --- Provider Configuration ---

/** Image quality/detail level for OpenAI-compatible vision API calls. */
export type ImageDetail = "low" | "high" | "auto";

/** Unified configuration for the vision model provider. */
export interface ProviderConfig {
  /** Base URL for the OpenAI-compatible API endpoint (e.g., "https://api.openai.com/v1"). */
  baseUrl: string;
  /** API key for authentication (Bearer token). */
  apiKey: string;
  /** Model identifier (e.g., "gpt-4o", "gemini-1.5-pro"). */
  model: string;
  /** Whether the provider supports native video input. Default: false. */
  supportsNativeVideo: boolean;
  /** Maximum number of images allowed per single API request. Default: 10. */
  maxImagesPerRequest: number;
  /** Image detail/quality level for vision models. Default: "auto". */
  imageDetail: ImageDetail;
  /** Request timeout in milliseconds. Default: 60000. */
  timeout: number;
  /** FPS hint for native video input providers that support video_url. Default: 2. */
  nativeVideoFps: number;
}

// --- Image Input Types ---

/** Base64-encoded image input. */
export interface ImageInputBase64 {
  type: "base64";
  /** MIME type of the image (e.g., "image/png", "image/jpeg"). */
  mimeType: string;
  /** Raw base64-encoded image data (without data URI prefix). */
  data: string;
}

/** URL-based image input (remote URL or data URI). */
export interface ImageInputUrl {
  type: "url";
  /** URL pointing to the image resource. */
  url: string;
}

/** Discriminated union for image input sources used in API requests. */
export type ImageInput = ImageInputBase64 | ImageInputUrl;

/** Result from image loading/processing operations. */
export interface ImageLoadResult {
  /** MIME type of the loaded image. */
  mimeType: string;
  /** Base64-encoded image data (without the "data:..." prefix). */
  data: string;
}

/** Base64-encoded video input. */
export interface VideoInputBase64 {
  type: "base64";
  /** MIME type of the video (e.g., "video/mp4"). */
  mimeType: string;
  /** Raw base64-encoded video data (without data URI prefix). */
  data: string;
  /** Optional FPS hint for native video understanding providers. */
  fps?: number;
}

/** URL-based video input (remote URL or data URI). */
export interface VideoInputUrl {
  type: "url";
  /** URL or data URI pointing to the video resource. */
  url: string;
  /** Optional FPS hint for native video understanding providers. */
  fps?: number;
}

/** Discriminated union for native video input sources used in API requests. */
export type VideoInput = VideoInputBase64 | VideoInputUrl;

/** Result from video loading/processing operations. */
export interface VideoLoadResult {
  /** MIME type of the loaded video. */
  mimeType: string;
  /** Base64-encoded video data (without the "data:..." prefix). */
  data: string;
  /** Original file size in bytes. */
  sizeBytes: number;
  /** Base64 string size in bytes. */
  base64Bytes: number;
}

// --- Video Frame Types ---

/** A single frame extracted from a video file. */
export interface VideoFrame {
  /** Zero-based index of the frame in the extraction sequence. */
  index: number;
  /** MIME type of the frame image (typically "image/jpeg"). */
  mimeType: string;
  /** Base64-encoded frame image data. */
  data: string;
}

/** Local video tool input metadata for the video_analysis tool. */
export interface LocalVideoInput {
  /** Local file path to the video file. */
  path: string;
  /** Optional user prompt for video analysis. */
  prompt?: string;
}

/** Configuration for video frame extraction. */
export interface VideoFrameExtractOptions {
  /** Maximum number of frames to extract (default: 3). */
  maxFrames: number;
  /** Maximum file size in bytes before rejection (default: 8MB). */
  maxSizeBytes: number;
}

// --- Tool Result Types ---

/** Standard MCP tool response content item. */
export interface TextContent {
  type: "text";
  /** The text content to return to the MCP client. */
  text: string;
}

/** Standardized MCP tool result format. */
export interface ToolResult {
  /** Array of content items (typically a single text item). */
  content: TextContent[];
  /** Whether this result represents an error. Default: false. */
  isError?: boolean;
  /** Allow SDK-internal properties to propagate through. */
  [key: string]: unknown;
}

// --- OpenAI-Compatible API Types ---

/** Content part in an OpenAI multimodal message (text). */
export interface MessageContentText {
  type: "text";
  /** The text content. */
  text: string;
}

/** Content part in an OpenAI multimodal message (image URL). */
export interface MessageContentImageUrl {
  type: "image_url";
  image_url: {
    /** URL or base64 data URI for the image. */
    url: string;
    /** Image detail level. */
    detail?: ImageDetail;
  };
}

/** Content part in an OpenAI-compatible multimodal message (video URL/provider extension). */
export interface MessageContentVideoUrl {
  type: "video_url";
  video_url: {
    /** URL or base64 data URI for the video. */
    url: string;
  };
  /** Optional FPS hint for providers such as DashScope. */
  fps?: number;
}

/** Union of all message content part types. */
export type MessageContentPart =
  | MessageContentText
  | MessageContentImageUrl
  | MessageContentVideoUrl;

/** A single message in the OpenAI chat completions format. */
export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | MessageContentPart[];
}

/** Request body for the OpenAI-compatible Chat Completions API. */
export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  max_tokens?: number;
  temperature?: number;
}

/** A single choice in the OpenAI Chat Completions response. */
export interface ChatCompletionChoice {
  index: number;
  message: {
    role: string;
    content: string | null;
  };
  finish_reason: string;
}

/** Response body from the OpenAI-compatible Chat Completions API. */
export interface ChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ChatCompletionChoice[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// --- Tool Parameter Types ---

/** Allowed output formats for the ui_to_artifact tool. */
export type UiToArtifactOutputFormat = "code" | "prompt" | "design_spec" | "description";

/** Parameters for the ui_to_artifact tool. */
export interface UiToArtifactParams {
  /** Local file path or URL of the UI screenshot. */
  image: string;
  /** Desired output format. */
  output_format?: UiToArtifactOutputFormat;
  /** Additional natural language instructions. */
  extra_prompt?: string;
}

/** Parameters for the extract_text_from_screenshot tool. */
export interface ExtractTextParams {
  /** Local file path or URL of the screenshot. */
  image: string;
}

/** Parameters for the diagnose_error_screenshot tool. */
export interface DiagnoseErrorParams {
  /** Local file path or URL of the error screenshot. */
  image: string;
}

/** Parameters for the understand_technical_diagram tool. */
export interface UnderstandDiagramParams {
  /** Local file path or URL of the technical diagram. */
  image: string;
  /** Optional hint about diagram type (e.g., "UML", "ER", "architecture", "flowchart"). */
  diagram_type?: string;
}

/** Parameters for the analyze_data_visualization tool. */
export interface AnalyzeDataVizParams {
  /** Local file path or URL of the data visualization image. */
  image: string;
}

/** Parameters for the ui_diff_check tool. */
export interface UiDiffParams {
  /** Local file path or URL of the 'before' image. */
  image_before: string;
  /** Local file path or URL of the 'after' image. */
  image_after: string;
  /** Optional context description for the comparison. */
  description?: string;
}

/** Parameters for the image_analysis tool. */
export interface ImageAnalysisParams {
  /** Local file path or URL of the image to analyze. */
  image: string;
  /** Optional analysis prompt (defaults to "Describe this image in detail."). */
  prompt?: string;
}

/** Parameters for the video_analysis tool. */
export interface VideoAnalysisParams {
  /** Local file path to the video file. */
  video: string;
  /** Optional analysis prompt. */
  prompt?: string;
}
