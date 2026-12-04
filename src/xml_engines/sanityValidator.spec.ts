import {describe, expect, it} from 'vitest';

import {SanityValidator, type TSanityCode, type TUriLocations} from './sanityValidator';

// Severity and message are covered by their own tests.
const codesAndLines = (xml: string) =>
    SanityValidator.run(xml).violations.map((v) => ({code: v.code, line: v.line}));
const codes = (xml: string, uriLocations?: TUriLocations) =>
    SanityValidator.run(xml, uriLocations).violations.map((v) => v.code);
const at = (code: TSanityCode, line: number) => ({code, line});

describe('SanityValidator.run — forbidden characters in element text', () => {
    it('should_accept_clean_xml_with_no_violations', () => {
        expect(SanityValidator.run('<?xml version="1.0" encoding="UTF-8"?>\n<root/>').violations).toEqual([]);
    });

    it('should_flag_a_bare_ampersand', () => {
        expect(codesAndLines('<root>Smith & Sons</root>')).toEqual([at('AMPERSAND', 1)]);
    });

    it('should_flag_a_hash', () => {
        expect(codesAndLines('<root>Apt #5</root>')).toEqual([at('HASH', 1)]);
    });

    it('should_flag_a_double_dash', () => {
        expect(codesAndLines('<root>a--b</root>')).toEqual([at('DOUBLE_DASH', 1)]);
    });

    it('should_flag_a_slash_star_sequence', () => {
        expect(codesAndLines('<root>a/*b</root>')).toEqual([at('SLASH_STAR', 1)]);
    });

    it('should_flag_a_numeric_character_reference_starting_with_ampersand_hash', () => {
        expect(codesAndLines('<root>caf&#233;</root>')).toEqual([at('NUMERIC_REF', 1)]);
    });

    it('should_flag_a_bare_less_than_in_data', () => {
        expect(codesAndLines('<root>a < b</root>')).toEqual([at('LESS_THAN', 1)]);
    });

    it('should_flag_a_bare_greater_than_in_data', () => {
        expect(codesAndLines('<root>a > b</root>')).toEqual([at('GREATER_THAN', 1)]);
    });

    it('should_report_each_violation_ordered_by_position', () => {
        expect(codesAndLines('<root>#a & b</root>')).toEqual([at('HASH', 1), at('AMPERSAND', 1)]);
    });
});

describe('SanityValidator.run — allowed substitutions', () => {
    it('should_allow_the_amp_substitution', () => {
        expect(SanityValidator.run("<root>O'Brien &amp; Sons</root>").violations).toEqual([]);
    });

    it('should_allow_the_lt_and_gt_substitutions', () => {
        expect(SanityValidator.run('<root>a &lt;b&gt; c</root>').violations).toEqual([]);
    });

    it('should_not_treat_the_hash_inside_an_already_flagged_numeric_ref_as_a_separate_violation', () => {
        expect(codes('<root>&#65;</root>')).toEqual(['NUMERIC_REF']);
    });
});

describe('SanityValidator.run — markup is exempt', () => {
    it('should_not_flag_structural_angle_brackets', () => {
        expect(SanityValidator.run('<a><b>x</b></a>').violations).toEqual([]);
    });

    it('should_not_scan_processing_instruction_contents', () => {
        expect(SanityValidator.run('<root><?pi a & b?></root>').violations).toEqual([]);
    });
});

describe('SanityValidator.run — comments are not exempt', () => {
    it('should_flag_the_double_dash_and_angle_brackets_of_a_comment', () => {
        expect(codes('<root><!-- note --></root>')).toEqual([
            'LESS_THAN', 'DOUBLE_DASH', 'DOUBLE_DASH', 'GREATER_THAN',
        ]);
    });

    it('should_scan_forbidden_characters_inside_a_comment', () => {
        expect(codes('<root><!-- a & b # c --></root>')).toEqual([
            'LESS_THAN', 'DOUBLE_DASH', 'AMPERSAND', 'HASH', 'DOUBLE_DASH', 'GREATER_THAN',
        ]);
    });

    it('should_not_treat_a_tag_inside_a_comment_as_real_markup', () => {
        expect(codes('<root><!-- <b>x</b> --></root>')).toEqual([
            'LESS_THAN', 'DOUBLE_DASH', 'LESS_THAN', 'GREATER_THAN', 'LESS_THAN', 'GREATER_THAN', 'DOUBLE_DASH', 'GREATER_THAN',
        ]);
    });
});

describe('SanityValidator.run — CDATA carries a data value', () => {
    it('should_flag_a_double_dash_inside_cdata', () => {
        expect(codesAndLines('<root><![CDATA[a--b]]></root>')).toEqual([at('DOUBLE_DASH', 1)]);
    });

    it('should_scan_forbidden_characters_inside_cdata', () => {
        expect(codes('<root><![CDATA[a & b < c]]></root>')).toEqual(['AMPERSAND', 'LESS_THAN']);
    });

    it('should_accept_clean_cdata', () => {
        expect(SanityValidator.run('<root><![CDATA[plain text]]></root>').violations).toEqual([]);
    });

    it('should_scan_an_unterminated_cdata_section', () => {
        expect(codes('<root><![CDATA[a--b')).toEqual(['DOUBLE_DASH']);
    });
});

describe('SanityValidator.run — attribute values', () => {
    it('should_flag_a_forbidden_character_inside_an_attribute_value', () => {
        expect(codesAndLines('<doc note="a & b"/>')).toEqual([at('AMPERSAND', 1)]);
    });

    it('should_not_scan_namespace_declarations', () => {
        expect(SanityValidator.run('<root xmlns="http://x.example/a#b">ok</root>').violations).toEqual([]);
    });

    it('should_not_scan_schema_location_declarations', () => {
        const xml = '<root xsi:schemaLocation="urn:oecd:gir GIR_v1.0.xsd">ok</root>';
        expect(SanityValidator.run(xml).violations).toEqual([]);
    });
});

describe('SanityValidator.run — forbidden embedded content', () => {
    it('should_flag_a_hyperlink_in_data', () => {
        expect(codesAndLines('<root>see http://evil.example/x</root>')).toEqual([at('HYPERLINK', 1)]);
    });

    it('should_flag_a_hyperlink_in_a_non_namespace_attribute_value', () => {
        expect(codes('<link url="https://x.example/p">data</link>')).toEqual(['HYPERLINK']);
    });

    it('should_flag_a_javascript_component', () => {
        expect(codes('<root>click javascript:void(0)</root>')).toEqual(['JAVASCRIPT']);
    });

    it('should_flag_a_javascript_event_handler_attribute', () => {
        expect(codes('<root onclick="x">t</root>')).toEqual(['JAVASCRIPT']);
    });

    it('should_flag_an_executable_file_extension', () => {
        expect(codes('<root>run setup.exe now</root>')).toEqual(['EXECUTABLE']);
    });

    it('should_flag_a_compressed_archive_file_extension', () => {
        expect(codes('<root>open backup.zip</root>')).toEqual(['ARCHIVE']);
    });

    it('should_flag_a_base64_executable_by_its_magic_bytes', () => {
        expect(codes('<root>TVqQAAMAAAAEAAAA//8AALgAAAAA</root>')).toEqual(['EXECUTABLE']);
    });

    it('should_flag_a_base64_zip_archive_by_its_magic_bytes', () => {
        expect(codes('<root>UEsDBAoAAAAAAIdOAAAAAAAA</root>')).toEqual(['ARCHIVE']);
    });

    it('should_not_flag_a_plain_base64_blob_without_a_known_magic_signature', () => {
        expect(SanityValidator.run('<root>QUJDREVGR0hJSktMTU5PUFFSU1Q</root>').violations).toEqual([]);
    });
});

describe('SanityValidator.run — URI-typed locations', () => {
    it('should_not_flag_a_hyperlink_in_a_declared_attribute', () => {
        const xml = '<doc ref="https://x.example/schema.xsd"/>';
        expect(SanityValidator.run(xml, {attributes: ['ref']}).violations).toEqual([]);
    });

    it('should_match_a_declared_unprefixed_name_whatever_prefix_the_document_uses', () => {
        const xml = '<doc xlink:href="https://x.example/schema.xsd"/>';
        expect(SanityValidator.run(xml, {attributes: ['href']}).violations).toEqual([]);
    });

    it('should_require_an_exact_match_for_a_declared_prefixed_name', () => {
        const xml = '<doc href="https://x.example/schema.xsd"/>';
        expect(codes(xml, {attributes: ['xlink:href']})).toEqual(['HYPERLINK']);
    });

    it('should_keep_flagging_a_hyperlink_in_an_undeclared_attribute', () => {
        const xml = '<doc ref="https://x.example/a" other="https://x.example/b"/>';
        expect(codes(xml, {attributes: ['ref']})).toEqual(['HYPERLINK']);
    });

    it('should_not_flag_a_hyperlink_in_a_declared_element', () => {
        const xml = '<doc><ref>https://x.example/schema.xsd</ref></doc>';
        expect(SanityValidator.run(xml, {elements: ['ref']}).violations).toEqual([]);
    });

    it('should_flag_a_hyperlink_that_is_outside_the_declared_element', () => {
        const xml = '<doc><ref>https://x.example/a</ref>see https://x.example/b</doc>';
        expect(codes(xml, {elements: ['ref']})).toEqual(['HYPERLINK']);
    });

    it('should_not_take_an_element_name_as_an_attribute_name', () => {
        expect(codes('<doc ref="https://x.example/a"/>', {elements: ['ref']})).toEqual(['HYPERLINK']);
    });

    it('should_still_apply_the_character_checks_inside_a_declared_location', () => {
        const xml = '<doc ref="https://x.example/schema.xsd#Concept"/>';
        expect(codes(xml, {attributes: ['ref']})).toEqual(['HASH']);
    });
});

describe('SanityValidator.run — namespace URIs inside escaped markup', () => {
    it('should_not_flag_a_namespace_declared_in_an_escaped_fragment', () => {
        const xml = '<doc>&lt;div xmlns="http://www.w3.org/1999/xhtml"&gt;text&lt;/div&gt;</doc>';
        expect(SanityValidator.run(xml).violations).toEqual([]);
    });

    it('should_not_flag_a_prefixed_namespace_declared_in_an_escaped_fragment', () => {
        const xml = '<doc>&lt;x:div xmlns:x="http://www.w3.org/1999/xhtml"&gt;t&lt;/x:div&gt;</doc>';
        expect(SanityValidator.run(xml).violations).toEqual([]);
    });

    it('should_flag_a_hyperlink_carried_by_an_escaped_fragment', () => {
        const xml = '<doc>&lt;a href="http://evil.example/x"&gt;click&lt;/a&gt;</doc>';
        expect(codes(xml)).toEqual(['HYPERLINK']);
    });
});

describe('SanityValidator.forSchema', () => {
    const schema = (contents: string) => () => ({xsd: {fileName: 's.xsd', contents}});

    it('should_take_the_uri_typed_places_from_the_schema', () => {
        const step = SanityValidator.forSchema(schema('<xs:attribute name="ref" type="xs:anyURI"/>'));
        expect(step.run('<doc ref="https://x.example/a"/>').violations).toEqual([]);
    });

    it('should_flag_a_hyperlink_the_schema_does_not_type_as_a_uri', () => {
        const step = SanityValidator.forSchema(schema('<xs:attribute name="ref" type="xs:string"/>'));
        expect(step.run('<doc ref="https://x.example/a"/>').violations.map((v) => v.code)).toEqual(['HYPERLINK']);
    });
});

describe('SanityValidator.run — severity and line mapping', () => {
    it('should_mark_character_violations_as_errors', () => {
        expect(SanityValidator.run('<root>a # b</root>').violations[0].severity).toBe('error');
    });

    it('should_mark_heuristic_content_violations_as_suspicious', () => {
        expect(SanityValidator.run('<root>http://x.example</root>').violations[0].severity).toBe('suspicious');
    });

    it('should_report_the_1_based_line_of_a_violation', () => {
        expect(codesAndLines('<root>\nSmith & Sons</root>')).toEqual([at('AMPERSAND', 2)]);
    });
});

describe('SanityValidator.lineAt', () => {
    it('should_return_1_when_there_are_no_line_breaks', () => {
        expect(SanityValidator.lineAt([], 7)).toBe(1);
    });

    it('should_return_1_for_an_offset_before_the_first_break', () => {
        expect(SanityValidator.lineAt([5, 9], 3)).toBe(1);
    });

    it('should_return_the_line_for_an_offset_after_some_breaks', () => {
        expect(SanityValidator.lineAt([5, 9], 10)).toBe(3);
    });

    it('should_not_count_a_break_lying_exactly_at_the_offset', () => {
        expect(SanityValidator.lineAt([5, 9], 5)).toBe(1);
    });
});
