import {describe, expect, it} from 'vitest';
import {assertNoSaxonPitfall, findSaxonPitfalls} from './saxon.mjs';

describe('findSaxonPitfalls', () => {
    it('should_flag_a_nan_test_written_as_a_self_inequality', () => {
        expect(findSaxonPitfalls('<a/>\n<xsl:when test="$num != $num">0</xsl:when>')).toEqual([
            {line: 2, text: '$num != $num', fix: "test NaN with string($x) = 'NaN'"},
        ]);
    });

    it('should_accept_an_inequality_between_two_different_variables', () => {
        expect(findSaxonPitfalls('<xsl:if test="$num != $number"/>')).toEqual([]);
    });

    it('should_accept_the_portable_nan_test_and_a_self_equality', () => {
        expect(findSaxonPitfalls(`<xsl:if test="string($num) = 'NaN' or $num = $num"/>`)).toEqual([]);
    });
});

describe('assertNoSaxonPitfall', () => {
    it('should_throw_with_the_file_and_line_of_each_occurrence', () => {
        expect(() => assertNoSaxonPitfall('a.xsl', '\n$x != $x')).toThrow(/a\.xsl:2: "\$x != \$x"/);
    });
});
