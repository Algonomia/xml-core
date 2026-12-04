import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {describe, expect, it} from 'vitest';
import {AlphaPipeline} from '@fixture/alpha';
import {BetaPipeline} from '@fixture/beta';
import {expectedInvalidReport, invalidDocument, validDocument} from './documents';

const PIPELINES = {alpha: AlphaPipeline, beta: BetaPipeline} as const;
const NAMES = ['alpha', 'beta'] as const;

// Every run races a timeout: a worker or wasm that never answers must fail the test, not hang it.
const _run = (name: typeof NAMES[number], xml: string) => PIPELINES[name].run(xml, {timeoutMs: 20000});

describe.each(NAMES)('%s pipeline (node)', (name) => {
    it('should_report_nothing_on_a_valid_document', async () => {
        const bag = await _run(name, validDocument(name));
        expect(bag['sanity']).toEqual({violations: []});
        expect(bag['xsd']).toEqual([]);
        expect(bag['rules']).toEqual([]);
        expect(bag['summary']).toBe(`<?xml version="1.0" encoding="UTF-8"?><summary fixture="${name}" country="FR" count="2" total="30.50"/>`);
    });

    it('should_report_the_xmllint_error_of_a_document_invalid_against_its_schema', async () => {
        const bag = await _run(name, invalidDocument(name));
        expect(bag['xsd']).toEqual(expectedInvalidReport(name).xsd);
    });

    it('should_report_the_exact_xsd_and_schematron_errors_of_an_invalid_document', async () => {
        const {[name]: _input, ...report} = await _run(name, invalidDocument(name));
        expect(report).toEqual(expectedInvalidReport(name));
    });

    it('should_expose_its_rules_catalog', () => {
        expect(Object.keys(PIPELINES[name].catalog())).toEqual([name.toUpperCase()]);
    });

    it('should_reject_a_doctype_declaration', async () => {
        await expect(_run(name, `<!DOCTYPE x><${name}/>`)).rejects.toThrow(/not allowed/);
    });

    // The package holds its own assets and code; the engines are imported from xml-core's dist.
    it('should_import_xml_core_instead_of_bundling_it', () => {
        const bundle = readFileSync(createRequire(import.meta.url).resolve(`@fixture/${name}`), 'utf-8');
        expect(bundle).toMatch(/^import \{[^}]*\} from "@algonomia\/xml-core";$/m);
        // Its own code and inlined assets only: SaxonJS alone is about 2 MB.
        expect(bundle.length).toBeLessThan(100_000);
    });
});

describe('both packages on one xml-core, in one process', () => {
    it('should_keep_each_report_correct_when_runs_interleave', async () => {
        const order = ['alpha', 'beta', 'alpha', 'beta'] as const;
        const reports = await Promise.all(order.map((name) => _run(name, invalidDocument(name))));
        expect(reports.map((bag) => [bag['xsd'], bag['rules']])).toEqual(
            order.map((name) => [expectedInvalidReport(name).xsd, expectedInvalidReport(name).rules]),
        );
    });
});
