export interface OutboxMessage {
    type: string;
    payload: unknown;
    tenantId?: string;
    createdAt?: Date;
}

/**
 * Generic transactional outbox. Приложение пишет в той же TX; доставка — после afterCommit.
 */
export interface Outbox {
    enqueue(message: OutboxMessage): Promise<void>;
}
