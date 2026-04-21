import OpenAI from "openai";
import type {
  ProviderConfig,
  ImageInput,
  VideoInput,
  MessageContentPart,
} from "../types/index.js";
import { getPrompt, type PromptKey } from "../prompts/index.js";

/** Options for the `analyze` method. */
export interface AnalyzeOptions {
  prompt: string;
  images?: ImageInput[];
  videos?: VideoInput[];
  systemPrompt?: string;
  maxTokens?: number;
  promptKey?: PromptKey;
}

/**
 * Unified API client for any OpenAI-compatible vision provider,
 * built on the official `openai` Node SDK.
 *
 * Handles multimodal chat completion requests with support for multiple images,
 * configurable timeouts, and detail levels.
 */
export class VisionClient {
  readonly #config: ProviderConfig;
  readonly #sdk: OpenAI;

  get supportsNativeVideo(): boolean {
    return this.#config.supportsNativeVideo;
  }

  get nativeVideoFps(): number {
    return this.#config.nativeVideoFps;
  }

  constructor(config: ProviderConfig) {
    this.#config = config;
    this.#sdk = new OpenAI({
      apiKey: config.apiKey,
      baseURL: this.#normalizeBaseUrl(config.baseUrl),
      timeout: config.timeout,
    });
  }

  /**
   * Send a multimodal analysis request to the configured provider.
   *
   * @param options - Analysis parameters including prompt, images, and optional overrides.
   * @returns The extracted text content from the model's response.
   * @throws Error if the API call fails, times out, or the response is unparseable.
   */
  async analyze(options: AnalyzeOptions): Promise<string> {
    const {
      prompt,
      images = [],
      videos = [],
      systemPrompt,
      maxTokens,
      promptKey,
    } = options;

    if (images.length > this.#config.maxImagesPerRequest) {
      throw new Error(
        `Too many images: ${images.length} exceeds the configured maximum of ${this.#config.maxImagesPerRequest}.`,
      );
    }

    if (images.length === 0 && videos.length === 0) {
      throw new Error("At least one image or video is required for analysis.");
    }

    const contentParts: MessageContentPart[] = [
      { type: "text", text: prompt },
    ];

    for (const image of images) {
      if (image.type === "base64") {
        contentParts.push({
          type: "image_url",
          image_url: {
            url: `data:${image.mimeType};base64,${image.data}`,
            detail: this.#config.imageDetail,
          },
        });
      } else {
        contentParts.push({
          type: "image_url",
          image_url: {
            url: image.url,
            detail: this.#config.imageDetail,
          },
        });
      }
    }

    for (const video of videos) {
      if (video.type === "base64") {
        contentParts.push({
          type: "video_url",
          video_url: {
            url: `data:${video.mimeType};base64,${video.data}`,
          },
          fps: video.fps ?? this.#config.nativeVideoFps,
        });
      } else {
        contentParts.push({
          type: "video_url",
          video_url: {
            url: video.url,
          },
          fps: video.fps ?? this.#config.nativeVideoFps,
        });
      }
    }

    const resolvedSystemPrompt = systemPrompt ?? (promptKey ? getPrompt(promptKey).system : undefined);

    if (videos.length > 0) {
      return this.#chatCompletionRaw(
        this.#buildRawRequestBody({
          contentParts,
          maxTokens,
          systemPrompt: resolvedSystemPrompt,
        }),
      );
    }

    return this.#chatCompletion(
      this.#buildTypedRequestBody({
        contentParts,
        maxTokens,
        systemPrompt: resolvedSystemPrompt,
      }),
    );
  }

  #buildTypedRequestBody({
    contentParts,
    maxTokens,
    systemPrompt,
  }: {
    contentParts: MessageContentPart[];
    maxTokens?: number;
    systemPrompt?: string;
  }): OpenAI.Chat.ChatCompletionCreateParamsNonStreaming {
    const userMessage: OpenAI.Chat.ChatCompletionUserMessageParam = {
      role: "user",
      content: this.#toSdkContentParts(contentParts),
    };

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];
    if (systemPrompt) {
      messages.push({ role: "system", content: systemPrompt });
    }
    messages.push(userMessage);

    const requestBody: OpenAI.Chat.ChatCompletionCreateParamsNonStreaming = {
      model: this.#config.model,
      messages,
    };

    if (maxTokens !== undefined) {
      requestBody.max_tokens = maxTokens;
    }

    return requestBody;
  }

  #buildRawRequestBody({
    contentParts,
    maxTokens,
    systemPrompt,
  }: {
    contentParts: MessageContentPart[];
    maxTokens?: number;
    systemPrompt?: string;
  }): Record<string, unknown> {
    const messages: Array<Record<string, unknown>> = [];
    if (systemPrompt) {
      messages.push({ role: "system", content: systemPrompt });
    }

    messages.push({
      role: "user",
      content: contentParts,
    });

    return {
      model: this.#config.model,
      messages,
      ...(maxTokens !== undefined ? { max_tokens: maxTokens } : {}),
    };
  }

  async #chatCompletion(
    body: OpenAI.Chat.ChatCompletionCreateParamsNonStreaming,
  ): Promise<string> {
    try {
      const response = await this.#sdk.chat.completions.create(body);
      return this.#extractResponseText(response);
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.name === "AbortError" || error.message.includes("timeout"))
      ) {
        throw new Error(
          `Request timed out after ${this.#config.timeout}ms.`,
        );
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Unexpected error during API call: ${String(error)}`);
    }
  }

  async #chatCompletionRaw(body: Record<string, unknown>): Promise<string> {
    try {
      const response = await this.#sdk.post<Record<string, unknown>, OpenAI.Chat.ChatCompletion>(
        "/chat/completions",
        { body },
      );
      return this.#extractResponseText(response);
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.name === "AbortError" || error.message.includes("timeout"))
      ) {
        throw new Error(
          `Request timed out after ${this.#config.timeout}ms.`,
        );
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Unexpected error during API call: ${String(error)}`);
    }
  }

  #extractResponseText(response: OpenAI.Chat.ChatCompletion): string {
    const firstChoice = response.choices?.[0];
    const content = firstChoice?.message?.content;

    if (content == null || content === "") {
      throw new Error(
        "Model returned empty or missing content in the response.",
      );
    }

    if (Array.isArray(content)) {
      const textContent = content
        .filter((part): part is OpenAI.Chat.Completions.ChatCompletionContentPartText => {
          return part.type === "text";
        })
        .map((part) => part.text)
        .join("\n")
        .trim();

      if (!textContent) {
        throw new Error(
          "Model returned structured content, but no text content could be extracted.",
        );
      }

      return textContent;
    }

    return content;
  }

  #normalizeBaseUrl(raw: string): string {
    let url = raw.trim();
    if (url.endsWith("/")) {
      url = url.slice(0, -1);
    }
    return url;
  }

  #toSdkContentParts(
    parts: MessageContentPart[],
  ): OpenAI.Chat.ChatCompletionContentPart[] {
    return parts.map((part) => {
      if (part.type === "text") {
        return {
          type: "text",
          text: part.text,
        } satisfies OpenAI.Chat.ChatCompletionContentPartText;
      }

      if (part.type === "video_url") {
        throw new Error(
          "video_url content parts must use the raw provider request path instead of the typed OpenAI SDK content part mapper.",
        );
      }

      return {
        type: "image_url",
        image_url: {
          url: part.image_url.url,
          detail: part.image_url.detail,
        },
      } satisfies OpenAI.Chat.ChatCompletionContentPartImage;
    });
  }
}
