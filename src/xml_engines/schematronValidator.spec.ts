import {beforeEach, describe, expect, it, vi} from 'vitest';

const {transform} = vi.hoisted(() => ({transform: vi.fn()}));
vi.mock('saxonjs', () => ({SaxonJS: {transform}}));

import {SchematronValidator} from './schematronValidator';
import {XmlEngineError} from './xmlEngineError';

const SCHEMATRON = {key: 'TEST', sef: {N: 'package'}};
const SVRL = `<svrl:schematron-output xmlns:svrl="http://purl.oclc.org/dsdl/svrl">
  <svrl:failed-assert test="false()" patternId="rule-1" location="/Q{}root[1]">
    <svrl:text>[cat][sub][1] Something is wrong.</svrl:text>
  </svrl:failed-assert>
</svrl:schematron-output>`;

describe('SchematronValidator.validate', () => {
    beforeEach(() => {
        transform.mockReset();
        transform.mockReturnValue({principalResult: SVRL});
    });

    it('should_pass_no_stylesheet_parameters_when_none_are_given', () => {
        SchematronValidator.validate('<root/>', SCHEMATRON);
        expect(transform.mock.calls[0][0].stylesheetParams).toEqual({});
    });

    it('should_pass_parameters_as_no_namespace_EQNames', () => {
        SchematronValidator.validate('<root/>', SCHEMATRON, {integerTolerance: 'outward-integer-bounds', amountPairSign: 'lexical'});
        expect(transform.mock.calls[0][0].stylesheetParams).toEqual({
            'Q{}integerTolerance': 'outward-integer-bounds',
            'Q{}amountPairSign': 'lexical',
        });
    });

    it('should_return_the_failed_assertions_of_the_report', () => {
        expect(SchematronValidator.validate('<root/>', SCHEMATRON, {x: 'y'})).toEqual([{
            test: 'false()',
            patternId: 'rule-1',
            xPath: '/Q{}root[1]',
            message: '[cat][sub][1] Something is wrong.',
        }]);
    });
});

describe('SchematronValidator.validate on an engine without a report', () => {
    beforeEach(() => transform.mockReset());

    it('should_throw_when_saxon_returns_nothing', () => {
        transform.mockReturnValue(undefined);
        expect(() => SchematronValidator.validate('<root/>', SCHEMATRON)).toThrow(XmlEngineError);
    });

    it('should_throw_when_the_result_is_not_an_svrl_report', () => {
        transform.mockReturnValue({principalResult: '<html/>'});
        expect(() => SchematronValidator.validate('<root/>', SCHEMATRON)).toThrow(XmlEngineError);
    });
});
