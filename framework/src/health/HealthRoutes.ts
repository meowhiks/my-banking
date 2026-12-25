import { EndpointRegistry } from '../http/EndpointRegistry.js';
import { RequestEntity } from '../http/RequestEntity.js';
import { ResponseEntity } from '../http/ResponseEntity.js';

export interface HealthChecks {
    isLive: () => boolean;
    isAcceptingTraffic: () => boolean;
    /** Если задано — ready проверяет зависимость (например PG). */
    checkDependencies?: () => Promise<{
        ready: boolean;
        status: 'ok' | 'degraded' | 'not_ready';
        details?: Record<string, unknown>;
    }>;
}

/**
 * Встроенные probes.
 */
export function registerHealthRoutes(
    registry: EndpointRegistry,
    checks: HealthChecks
): void {
    registry.get('/health/live', async (_req: RequestEntity) => {
        if (!checks.isLive()) {
            return ResponseEntity.status(503).json({ status: 'down' });
        }
        return ResponseEntity.json({ status: 'ok' });
    });

    registry.get('/health/ready', async (_req: RequestEntity) => {
        if (!checks.isAcceptingTraffic()) {
            return ResponseEntity.status(503).json({
                status: 'not_ready',
                reason: 'draining',
            });
        }

        if (checks.checkDependencies) {
            const result = await checks.checkDependencies();
            if (!result.ready) {
                return ResponseEntity.status(503).json(result);
            }
            return ResponseEntity.json(result);
        }

        return ResponseEntity.json({ status: 'ok', ready: true });
    });
}
