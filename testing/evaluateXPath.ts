import {SaxonJS} from "saxonjs";

// Test helper: queries an XML document with XPath 3.1, for assertions that a substring would make
// fragile. Returns the items in document order; select strings with string() when values are wanted.
export async function evaluateXPath(xml: string, expression: string, namespaces: Readonly<Record<string, string>> = {}): Promise<unknown[]> {
    const document = await SaxonJS.getResource({text: xml, type: 'xml'});
    return SaxonJS.XPath.evaluate(expression, document, {namespaceContext: {...namespaces}, resultForm: 'array'});
}
