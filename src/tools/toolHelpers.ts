import { AmazonMcpError } from "../errors.js";

export function jsonResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function formatToolError(err: unknown) {
  if (err instanceof AmazonMcpError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              error: err.code,
              message: err.message,
              retryable: err.retryable,
              ...(err.details ? { details: err.details } : {}),
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ error: "INTERNAL_ERROR", message, retryable: false }, null, 2),
      },
    ],
  };
}
