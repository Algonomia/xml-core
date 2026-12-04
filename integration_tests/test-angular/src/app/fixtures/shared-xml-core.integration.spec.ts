import type { Bag } from '@fixture/alpha';
import { expectedInvalidReport, invalidDocument, validDocument } from './documents';
import { SERVED_ASSETS } from './served-assets.generated';

type TName = 'alpha' | 'beta';

// Lazy, as an application loads a pipeline package; both run on the one xml-core the app serves.
const _pipelines = {
    alpha: () => import('@fixture/alpha').then((m) => m.AlphaPipeline),
    beta: () => import('@fixture/beta').then((m) => m.BetaPipeline),
} as const;

// Every run races a timeout: a worker or wasm that never answers must fail the test, not hang it.
const _run = async (name: TName, xml: string): Promise<Bag> => (await _pipelines[name]()).run(xml, { timeoutMs: 20000 });

describe('two packages on one xml-core, in one page (browser)', () => {
    const consoleErrors: unknown[][] = [];
    const unhandled: unknown[] = [];
    const onRejection = (event: PromiseRejectionEvent) => unhandled.push(event.reason);
    const onError = (event: ErrorEvent) => unhandled.push(event.error ?? event.message);
    const originalConsoleError = console.error;

    beforeAll(() => {
        console.error = (...args: unknown[]) => { consoleErrors.push(args); originalConsoleError(...args); };
        window.addEventListener('unhandledrejection', onRejection);
        window.addEventListener('error', onError);
    });

    afterAll(() => {
        console.error = originalConsoleError;
        window.removeEventListener('unhandledrejection', onRejection);
        window.removeEventListener('error', onError);
    });

    afterEach(() => {
        expect(consoleErrors).toEqual([]);
        expect(unhandled).toEqual([]);
    });

    for (const name of ['alpha', 'beta'] as const) {
        it(`should_report_nothing_on_a_valid_${name}_document`, async () => {
            const bag = await _run(name, validDocument(name));
            expect(bag['xsd']).toEqual([]);
            expect(bag['rules']).toEqual([]);
            expect(bag['summary']).toBe(`<?xml version="1.0" encoding="UTF-8"?><summary fixture="${name}" country="FR" count="2" total="30.50"/>`);
        });

        it(`should_report_the_xmllint_error_of_a_${name}_document_invalid_against_its_schema`, async () => {
            const bag = await _run(name, invalidDocument(name));
            expect(bag['xsd']).toEqual(expectedInvalidReport(name).xsd);
        });

        it(`should_report_the_exact_errors_of_an_invalid_${name}_document`, async () => {
            const { [name]: _input, ...report } = await _run(name, invalidDocument(name));
            expect(report).toEqual(expectedInvalidReport(name));
        });
    }

    it('should_keep_each_report_correct_when_runs_interleave', async () => {
        const order: TName[] = ['alpha', 'beta', 'alpha', 'beta'];
        const reports = await Promise.all(order.map((name) => _run(name, invalidDocument(name))));
        expect(reports.map((bag) => [bag['xsd'], bag['rules']])).toEqual(
            order.map((name) => [expectedInvalidReport(name).xsd, expectedInvalidReport(name).rules]),
        );
    });

    // The worker fetches the wasm, out of reach of the page's own observers, so the names xml-core's
    // browser dist emitted are listed at build time and requested here the way the worker requests them.
    for (const file of SERVED_ASSETS) {
        it(`should_serve_${file}_from_the_app_root`, async () => {
            const response = await fetch(new URL(file, document.baseURI));
            expect(response.status).toBe(200);
            if (file.endsWith('.wasm')) {
                expect(response.headers.get('content-type')).toBe('application/wasm');
                expect(WebAssembly.validate(await response.arrayBuffer())).toBe(true);
            }
        });
    }
});
