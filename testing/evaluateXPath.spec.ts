import {describe, expect, it} from 'vitest';
import {evaluateXPath} from './evaluateXPath';

describe('evaluateXPath', () => {
    it('should_return_the_selected_values_in_document_order', async () => {
        expect(await evaluateXPath('<a><b>1</b><b>2</b></a>', '/a/b/string()')).toEqual(['1', '2']);
    });

    it('should_resolve_the_given_namespace_prefixes', async () => {
        const xml = '<x:a xmlns:x="urn:x"><x:b n="v"/></x:a>';
        expect(await evaluateXPath(xml, '//x:b/@n/string()', {x: 'urn:x'})).toEqual(['v']);
    });

    it('should_return_nothing_when_nothing_matches', async () => {
        expect(await evaluateXPath('<a/>', '/a/b')).toEqual([]);
    });
});
