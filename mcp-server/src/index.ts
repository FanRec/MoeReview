#!/usr/bin/env node
/**
 * MCP Agent Adapter.
 *
 * This process speaks MCP over stdio and proxies every tool call to the
 * long-lived MoeReview Hub. It intentionally does not host the web UI and does
 * not kill any existing process or port owner.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { allTools, TOOL_DESCRIPTIONS } from "./tools/registry.js";
import { callHubTool, heartbeatAgent, registerAgent } from "./hub/client.js";

async function main(): Promise<void> {
  let agentId: string | null = null;

  try {
    const registration = await registerAgent(process.env.MOEREVIEW_AGENT_NAME ?? "MCP Agent");
    agentId = registration.agentId;
    console.error(
      registration.boundSessionId
        ? `[moereview] Connected to Hub as ${registration.agentId}, bound session ${registration.boundSessionId}.`
        : `[moereview] Connected to Hub as ${registration.agentId}, currently unbound. Use create_conversation_binding or claim_session.`,
    );
  } catch (error) {
    console.error(
      `[moereview] MoeReview Hub is not running. Start the Hub first with "npm run hub". ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  if (agentId) {
    setInterval(() => {
      void heartbeatAgent(agentId as string).catch((error) => {
        console.error(`[moereview] Hub heartbeat failed: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, 10_000).unref();
  }

  const server = new McpServer({
    name: "moereview-agent-adapter",
    version: "0.2.0",
  });

  for (const [name, def] of Object.entries(allTools)) {
    const description = TOOL_DESCRIPTIONS[name] ?? `${name} tool.`;
    server.registerTool(
      name,
      { description, inputSchema: def.schema } as never,
      (async (args: Record<string, unknown>) => {
        if (!agentId) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    ok: false,
                    error: "MoeReview Hub is not running. Start it with `npm run hub` in mcp-server.",
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        const result = await callHubTool(agentId, name, args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }) as never,
    );
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[moereview] MCP adapter ready. ${Object.keys(allTools).length} tools registered.`);
}

main().catch((err) => {
  console.error("[moereview] Fatal:", err);
  process.exit(1);
});
