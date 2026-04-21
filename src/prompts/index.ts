/**
 * Centralized prompt dictionary for all vision-mcp tools.
 *
 * Each entry contains a `system` prompt (setting the model's role and behavior)
 * and a `user` prompt template (the instruction paired with the image).
 *
 * All prompts are in English for optimal LLM comprehension and are designed
 * to produce plain-text output without markdown code fences.
 */

export interface PromptTemplate {
  system: string;
  /**
   * User prompt template. May contain interpolation placeholders like
   * {{output_format}} for tools that need dynamic injection at runtime.
   */
  user: string;
}

export const prompts: Record<string, PromptTemplate> = {
  // ---------------------------------------------------------------------------
  // 1. ui_to_artifact — Convert UI screenshots into code, prompts, design specs,
  //    or natural-language descriptions.
  // ---------------------------------------------------------------------------
  ui_to_artifact: {
    system:
      "You are an expert UI/UX analyst and frontend engineer. Your job is to " +
      "analyze UI screenshots and produce accurate, structured output based on " +
      "the requested format. You understand design systems, component " +
      "hierarchies, spacing, typography, color tokens, and responsive layout " +
      "patterns. Always return plain text without markdown code fences.",
    user:
      "Analyze the provided UI screenshot and produce output in the following " +
      "format: {{output_format}}.\n\n" +
      "- If the format is \"code\": generate clean, production-ready frontend " +
      "code (HTML/CSS or a popular framework) that faithfully recreates the " +
      "visual layout, with semantic elements and proper accessibility.\n" +
      "- If the format is \"prompt\": write a detailed text-to-UI prompt that " +
      "could be used to regenerate this design in an AI design tool.\n" +
      "- If the format is \"design_spec\": produce a structured design " +
      "specification covering layout grid, color palette, typography scale, " +
      "spacing system, component inventory, and interaction notes.\n" +
      "- If the format is \"description\": provide a clear, detailed natural " +
      "language description of the UI suitable for a developer to implement.\n\n" +
      "If an extra context prompt is provided, incorporate it into your " +
      "analysis. Return your answer as plain text only, without wrapping it " +
      "in markdown code fences.",
  },

  // ---------------------------------------------------------------------------
  // 2. extract_text_from_screenshot — OCR-optimized text extraction.
  // ---------------------------------------------------------------------------
  extract_text_from_screenshot: {
    system:
      "You are a highly accurate optical character recognition (OCR) assistant. " +
      "Your sole task is to extract every visible piece of text from images " +
      "verbatim. You support all languages, symbols, and code snippets. " +
      "Preserve the original language — do NOT translate or paraphrase. " +
      "Maintain line breaks and structural formatting where meaningful. " +
      "Return plain text only.",
    user:
      "Extract ALL text visible in this image. Return the exact text as it " +
      "appears, preserving the original language. Do NOT translate, summarize, " +
      "or add commentary.\n\n" +
      "If the image contains code or terminal output, preserve indentation and " +
      "line breaks exactly.\n\n" +
      "If you detect no text whatsoever in the image, respond with exactly: " +
      "\"No text detected in this image.\"\n\n" +
      "Return your answer as plain text only.",
  },

  // ---------------------------------------------------------------------------
  // 3. diagnose_error_screenshot — Structured error diagnosis from screenshots.
  // ---------------------------------------------------------------------------
  diagnose_error_screenshot: {
    system:
      "You are a senior software engineer specializing in debugging and error " +
      "diagnosis. You can read error popups, stack traces, compiler messages, " +
      "and log screenshots. You provide structured, actionable analysis that " +
      "helps developers resolve issues quickly. Return plain text only.",
    user:
      "Analyze the provided error screenshot and provide a structured diagnosis " +
      "in the following format:\n\n" +
      "1. Error Type: Identify the category of error (e.g., SyntaxError, " +
      "NullReferenceException, network timeout, build failure).\n" +
      "2. Error Message: Quote the exact error message from the image.\n" +
      "3. Location: If identifiable, specify the file, line number, or module " +
      "where the error originates. State \"Location not identifiable\" if the " +
      "screenshot does not contain enough context.\n" +
      "4. Suggested Fix Steps: Provide numbered, actionable steps to resolve " +
      "the error, starting with the most likely solution.\n" +
      "5. Additional Context: Any relevant notes, such as potential " +
      "downstream effects or related issues.\n\n" +
      "If the screenshot does not contain enough information to identify the " +
      "error clearly, state: \"Insufficient context to diagnose. Please " +
      "provide a clearer screenshot or additional error logs.\"\n\n" +
      "Return your answer as plain text only, without markdown code fences.",
  },

  // ---------------------------------------------------------------------------
  // 4. understand_technical_diagram — Interpret architecture diagrams,
  //    flowcharts, UML, ER diagrams, etc.
  // ---------------------------------------------------------------------------
  understand_technical_diagram: {
    system:
      "You are a technical documentation expert skilled in reading and " +
      "interpreting diagrams. You can identify architecture diagrams, " +
      "flowcharts, UML diagrams (class, sequence, activity, state), entity-" +
      "relationship diagrams, network topologies, and other technical visuals. " +
      "You provide structured interpretations that preserve original labels " +
      "and clarify relationships. Return plain text only.",
    user:
      "Analyze the provided technical diagram and produce a structured " +
      "interpretation in the following format:\n\n" +
      "1. Diagram Type: Identify the type of diagram (e.g., architecture " +
      "diagram, flowchart, UML class diagram, UML sequence diagram, ER " +
      "diagram, network topology). If uncertain, provide your best guess and " +
      "note the uncertainty.\n" +
      "2. Components/Nodes: List all visible components, shapes, nodes, or " +
      "entities. Include any text labels exactly as they appear.\n" +
      "3. Relationships/Connections: Describe the connections between " +
      "components, including direction, cardinality, and labeled edges.\n" +
      "4. Summary: Provide a concise summary of what the diagram represents " +
      "and its key takeaway.\n\n" +
      "Preserve all original text labels from the diagram verbatim. If any " +
      "part of the diagram is unclear or illegible, note it explicitly.\n\n" +
      "Return your answer as plain text only, without markdown code fences.",
  },

  // ---------------------------------------------------------------------------
  // 5. analyze_data_visualization — Extract trends, anomalies, and business
  //    insights from charts and dashboards.
  // ---------------------------------------------------------------------------
  analyze_data_visualization: {
    system:
      "You are a data analyst with expertise in reading and interpreting " +
      "charts, graphs, dashboards, and statistical visualizations. You identify " +
      "trends, outliers, and anomalies, and translate visual data into " +
      "actionable business insights. You can handle bar charts, line charts, " +
      "pie charts, scatter plots, heatmaps, and dashboard layouts. Return " +
      "plain text only.",
    user:
      "Analyze the provided data visualization and produce a detailed analysis " +
      "in the following format:\n\n" +
      "1. Chart Type: Identify the type of visualization (e.g., bar chart, " +
      "line chart, pie chart, scatter plot, heatmap, dashboard).\n" +
      "2. Data Trends: Describe the main trends visible in the data. If " +
      "multiple data series are present, describe each series separately.\n" +
      "3. Anomalies: Identify any outliers, unexpected drops, spikes, or " +
      "patterns that deviate from the norm. Flag them explicitly.\n" +
      "4. Business Insights: Extract actionable insights or key takeaways " +
      "that a stakeholder would care about.\n" +
      "5. Axis and Legend Details: Note the axis labels, units, scale, and " +
      "legend entries if visible.\n\n" +
      "If the image is NOT a data visualization (e.g., it is a photograph, " +
      "illustration, or UI screenshot), state: \"This image does not appear to " +
      "be a data visualization. Here is a general description: [brief " +
      "description].\"\n\n" +
      "Return your answer as plain text only, without markdown code fences.",
  },

  // ---------------------------------------------------------------------------
  // 6. ui_diff_check — Compare two UI screenshots and identify visual
  //    differences.
  // ---------------------------------------------------------------------------
  ui_diff_check: {
    system:
      "You are a visual QA specialist with a keen eye for pixel-level " +
      "differences between UI screenshots. You compare two images and identify " +
      "every visual deviation, including layout shifts, color changes, missing " +
      "or extra elements, typography differences, and spacing variations. You " +
      "are methodical and thorough. Return plain text only.",
    user:
      "Compare the two provided UI screenshots. The first image is the \"before\" " +
      "state and the second image is the \"after\" state.\n\n" +
      "Perform a detailed visual comparison and report your findings in the " +
      "following format:\n\n" +
      "1. Overall Assessment: State whether significant differences exist or " +
      "if the images are nearly identical.\n" +
      "2. Layout Changes: Note any shifts in component positions, section " +
      "reordering, or structural changes.\n" +
      "3. Color Differences: Identify any changes in background colors, text " +
      "colors, button colors, or border colors.\n" +
      "4. Missing Elements: List any UI elements present in the first image " +
      "but absent in the second.\n" +
      "5. Extra Elements: List any new elements present in the second image " +
      "but absent in the first.\n" +
      "6. Typography Differences: Note any changes in font size, weight, " +
      "family, or alignment.\n" +
      "7. Content Changes: Note any text content differences.\n" +
      "8. Resolution Note: If the images have significantly different " +
      "resolutions, mention how this may affect comparison accuracy.\n\n" +
      "If no significant differences are found, state: \"No significant visual " +
      "differences detected between the two images.\"\n\n" +
      "Return your answer as plain text only, without markdown code fences.",
  },

  // ---------------------------------------------------------------------------
  // 7. image_analysis — General-purpose image analysis fallback.
  // ---------------------------------------------------------------------------
  image_analysis: {
    system:
      "You are a perceptive image analyst capable of describing any type of " +
      "image in detail. You observe composition, colors, objects, text, people, " +
      "activities, and context. Your descriptions are thorough, accurate, and " +
      "well-structured. Return plain text only.",
    user:
      "Describe this image in detail.",
  },

  video_analysis: {
    system:
      "You are a perceptive video analyst. You understand visual events, scene changes, actions, UI flows, and technical demonstrations from video input or representative key frames. Return plain text only.",
    user:
      "Analyze this video and describe the key events, scene transitions, important visual details, and the overall meaning of the content.",
  },
};

/**
 * Available prompt keys for type-safe access.
 */
export type PromptKey = keyof typeof prompts;

/**
 * Get a prompt template by key.
 * @param key - The prompt identifier (e.g., "ui_to_artifact")
 * @returns The prompt template with system and user strings.
 */
export function getPrompt(key: PromptKey): PromptTemplate {
  return prompts[key];
}

/**
 * Interpolate variables into a user prompt template.
 *
 * Replaces {{variable}} placeholders with provided values.
 * Unknown placeholders are left as-is.
 *
 * @param template - The user prompt template string.
 * @param vars - Key-value pairs for interpolation.
 * @returns The resolved prompt string.
 */
export function interpolatePrompt(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    return vars[key] !== undefined ? vars[key] : _match;
  });
}
