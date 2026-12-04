import {describe, expect, it} from 'vitest';

import {XsdUriLocations} from './xsdUriLocations';

const schema = (body: string) => ({xsd: {fileName: 'main.xsd', contents: `<xs:schema>${body}</xs:schema>`}});
const withDep = (body: string, dep: string) => ({
    xsd: {fileName: 'main.xsd', contents: `<xs:schema>${body}</xs:schema>`},
    deps: [{fileName: 'dep.xsd', contents: `<xs:schema>${dep}</xs:schema>`}],
});

describe('XsdUriLocations.of', () => {
    it('should_report_an_attribute_typed_as_any_uri', () => {
        const found = XsdUriLocations.of(schema('<xs:attribute name="href" type="xs:anyURI"/>'));
        expect(found).toEqual({attributes: ['href'], elements: []});
    });

    it('should_report_an_element_typed_as_any_uri', () => {
        const found = XsdUriLocations.of(schema('<xs:element name="Website" type="xs:anyURI"/>'));
        expect(found).toEqual({attributes: [], elements: ['Website']});
    });

    it('should_report_an_attribute_restricting_any_uri_inline', () => {
        const found = XsdUriLocations.of(schema(
            '<attribute name="scheme" use="required">' +
            '<simpleType><restriction base="anyURI"><minLength value="1"/></restriction></simpleType>' +
            '</attribute>'
        ));
        expect(found.attributes).toEqual(['scheme']);
    });

    it('should_follow_a_named_type_derived_from_any_uri', () => {
        const found = XsdUriLocations.of(schema(
            '<xs:complexType name="anyURIItemType"><xs:simpleContent><xs:extension base="xs:anyURI"/></xs:simpleContent></xs:complexType>' +
            '<xs:element name="Reference" type="xbrli:anyURIItemType"/>'
        ));
        expect(found.elements).toEqual(['Reference']);
    });

    it('should_follow_a_named_type_declared_after_the_declaration_using_it', () => {
        const found = XsdUriLocations.of(schema(
            '<xs:element name="Reference" type="my:uriType"/>' +
            '<xs:simpleType name="uriType"><xs:restriction base="xs:anyURI"/></xs:simpleType>'
        ));
        expect(found.elements).toEqual(['Reference']);
    });

    it('should_read_the_dependencies_of_the_schema', () => {
        const found = XsdUriLocations.of(withDep(
            '<xs:element name="Root" type="xs:string"/>',
            '<xs:attribute name="href" type="xs:anyURI"/>'
        ));
        expect(found.attributes).toEqual(['href']);
    });

    it('should_ignore_a_declaration_that_is_not_a_uri', () => {
        const found = XsdUriLocations.of(schema(
            '<xs:element name="Name" type="xs:string"/><xs:attribute name="count" type="xs:integer"/>'
        ));
        expect(found).toEqual({attributes: [], elements: []});
    });

    it('should_report_the_same_result_for_the_same_schema', () => {
        const source = schema('<xs:attribute name="href" type="xs:anyURI"/>');
        expect(XsdUriLocations.of(source)).toBe(XsdUriLocations.of(source));
    });
});
