#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { VisionClient } from "./clients/vision-client.js";
import { getProviderConfig } from "./config/provider.js";
import { registerVisionTools } from "./tools/index.js";
import { safeLog } from "./utils/errors.js";

const SERVER_NAME = "vision-mcp";
const SERVER_VERSION = "0.1.0";

async function main(): Promise<void> {
  try {
    const config = getProviderConfig();
    const client = new VisionClient(config);

    const server = new McpServer({
      name: SERVER_NAME,
      version: SERVER_VERSION,
    });

    registerVisionTools(server, { client });

    const transport = new StdioServerTransport();
    await server.connect(transport);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    safeLog(`Startup failed: ${message}`);
    process.exitCode = 1;
  }
}

void main();
