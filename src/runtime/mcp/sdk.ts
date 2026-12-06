/**
 * The one import site of the MCP SDK and zod for both servers.
 * TRAP: no node_modules sits above this file, so the compile resolves these from
 * MCP_DEPS[0] (scripts/compile.ts). A bare sdk or zod import inside a server
 * folder resolves from that folder's own node_modules and bundles a second copy.
 */
export { z } from "zod";
export { McpServer, type RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
export { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
