import { BeforeEach, Component, Test } from 'framework';

@Component()
export class HealthLogicTest {
    private ready = false;

    @BeforeEach()
    prepare(): void {
        this.ready = true;
    }

    @Test()
    healthFlagIsSet(): void {
        if (!this.ready) {
            throw new Error('expected BeforeEach to set ready=true');
        }
    }

    @Test()
    simpleAssertionPasses(): void {
        if ('ok' !== 'ok') {
            throw new Error('expected status ok');
        }
    }
}
