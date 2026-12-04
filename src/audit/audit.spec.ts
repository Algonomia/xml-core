import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {AuditXsdValidator} from './AuditXsdValidator';
import {AuditToHtmlTransformer} from './AuditToHtmlTransformer';

const _fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf-8');
const MINIMAL = _fixture('minimal-audit.xml');
const EXAMPLE = _fixture('example-audit.xml');

describe('AuditXsdValidator.run', () => {
    it('should_accept_a_document_using_every_shape_and_xpath_form', async () => {
        expect(await AuditXsdValidator.run(MINIMAL)).toEqual([]);
    });

    it('should_report_an_unknown_table_shape', async () => {
        const errors = await AuditXsdValidator.run(MINIMAL.replace('shape="kv"', 'shape="pie"'));
        expect(errors).toHaveLength(1);
        expect(errors[0].message).toMatch(/'shape'.*'pie'/);
    });

    it('should_report_a_cell_xpath_without_a_position_or_predicate', async () => {
        const errors = await AuditXsdValidator.run(MINIMAL.replace('/Doc[1]/Header[1]/Country[1]', '/Doc/Header/Country'));
        expect(errors).toHaveLength(1);
        expect(errors[0].message).toMatch(/'xpath'.*'\/Doc\/Header\/Country'/);
    });
});

describe('AuditToHtmlTransformer.run', () => {
    it('should_render_the_title_and_the_sections', () => {
        const html = AuditToHtmlTransformer.run(EXAMPLE);
        expect(html).toMatch(/<title>[^<]*GIR Audit View — Example/);
        expect(html).toContain('Ultimate Parent Entity');
    });
});
