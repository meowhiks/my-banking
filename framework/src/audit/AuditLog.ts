export interface AuditEvent {
    action: string;
    actorId?: string;
    tenantId?: string;
    requestId?: string;
    resourceType?: string;
    resourceId?: string;
    metadata?: Record<string, unknown>;
    at?: Date;
}

/**
 * Append-only audit. Реализация в приложении; запись ideally в той же TX.
 */
export interface AuditLog {
    append(event: AuditEvent): Promise<void>;
}
