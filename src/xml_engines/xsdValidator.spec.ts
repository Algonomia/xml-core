import {beforeEach, describe, expect, it, vi} from 'vitest';

const {validateXML} = vi.hoisted(() => ({validateXML: vi.fn()}));
vi.mock('xmllint-wasm', () => ({validateXML}));

import {XsdValidator} from './xsdValidator';
import {XmlEngineError} from './xmlEngineError';

const SCHEMA = {xsd: {fileName: 'a.xsd', contents: '<xs:schema/>'}};

describe('XsdValidator.validate', () => {
    beforeEach(() => validateXML.mockReset());

    it('should_map_each_xmllint_error_to_message_line_and_file', async () => {
        validateXML.mockResolvedValue({
            valid: false,
            rawOutput: '',
            errors: [{message: 'bad', rawMessage: '', loc: {fileName: 'document.xml', lineNumber: 3}}, {message: 'worse', rawMessage: ''}],
        });
        expect(await XsdValidator.validate('<a/>', SCHEMA)).toEqual([
            {message: 'bad', line: 3, file: 'document.xml'},
            {message: 'worse', line: -1, file: ''},
        ]);
    });

    it('should_return_no_errors_for_a_valid_document', async () => {
        validateXML.mockResolvedValue({valid: true, rawOutput: '', errors: []});
        expect(await XsdValidator.validate('<a/>', SCHEMA)).toEqual([]);
    });

    it('should_throw_when_xmllint_returns_no_report', async () => {
        validateXML.mockResolvedValue(undefined);
        await expect(XsdValidator.validate('<a/>', SCHEMA)).rejects.toThrow(XmlEngineError);
    });

    it('should_throw_when_xmllint_rejects_without_errors', async () => {
        validateXML.mockResolvedValue({valid: false, rawOutput: 'boom', errors: []});
        await expect(XsdValidator.validate('<a/>', SCHEMA)).rejects.toThrow(/without reporting why: boom/);
    });
});
