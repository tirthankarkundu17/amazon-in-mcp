import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthAdapter } from "../amazon/authAdapter.js";
import { formatToolError, jsonResult } from "./toolHelpers.js";

export function registerSessionTools(server: McpServer, authAdapter: AuthAdapter): void {
  server.registerTool(
    "session_status",
    {
      description: "Check whether the local browser profile is logged into amazon.in and report active pincode.",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async () => {
      try {
        const status = await authAdapter.getSessionStatus();
        return jsonResult(status);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "open_login_browser",
    {
      description:
        "Open the persistent browser in visible mode on amazon.in so the user can manually complete login, 2FA, OTP, or CAPTCHA.",
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async () => {
      try {
        const status = await authAdapter.openLoginBrowser();
        return jsonResult(status);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
