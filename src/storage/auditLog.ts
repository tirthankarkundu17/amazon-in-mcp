export interface AuditEvent {
  timestamp: string;
  tool: string;
  action: string;
  asin?: string;
  orderId?: string;
  intentId?: string;
  totalInr?: number;
  status: string;
}

export class AuditLog {
  constructor(
    private readonly filePath: string,
    private readonly enabled: boolean,
  ) {}

  async record(_event: Omit<AuditEvent, "timestamp">): Promise<void> {
    // TODO(PR): Append sanitized JSONL event to this.filePath when enabled.
    void this.filePath;
    void this.enabled;
  }
}
