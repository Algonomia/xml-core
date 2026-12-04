import {
    Pipeline,
    SanityValidator,
    SchematronSource,
    SchematronValidator,
    XsdValidator,
    XsltTransformer,
    decompressB64ToJson,
    decompressB64ToString,
    type NamedXSD,
    type RuleInfo,
    type RunOptions,
} from '@algonomia/xml-core';
import schema from './assets/alpha.xsd';
import rulesSef from './assets/alpha.sef.json';
import rulesCatalog from './assets/alpha.rules.json';
import summarySef from './assets/alpha-to-summary.sef.json';

export type {Bag, SchematronErrors, TSanityReport, XSDErrors} from '@algonomia/xml-core';

// A pipeline that needs every engine of xml-core: the xmllint worker and its wasm (XSD), and SaxonJS
// (schematron and XSLT). Integration tests load it next to its twin to prove two packages run on one
// xml-core, in Node and in a browser page.
export class AlphaPipeline {
    static run(xml: string, options?: RunOptions) {
        return new Pipeline('alpha', [
            {step: SanityValidator.forSchema(() => _schema.xsd), inputKey: 'alpha', outputKey: 'sanity'},
            {step: _schema, inputKey: 'alpha', outputKey: 'xsd'},
            {step: _rules, inputKey: 'alpha', outputKey: 'rules'},
            {step: _summary, inputKey: 'alpha', outputKey: 'summary'},
        ]).run(xml, options);
    }

    static catalog() {
        return SchematronValidator.rulesCatalog(_source.schematron);
    }
}

const _schema = {
    _xsd: undefined as NamedXSD | undefined,
    get xsd(): NamedXSD {
        return (this._xsd ??= {xsd: {fileName: 'alpha.xsd', contents: decompressB64ToString(schema)}});
    },
    run(xml: string) {
        return XsdValidator.validate(xml, this.xsd);
    },
};

const _source = /*#__PURE__*/ new SchematronSource(() => ({
    key: 'ALPHA',
    sef: decompressB64ToJson(rulesSef),
    rules: decompressB64ToJson(rulesCatalog) as unknown as ReadonlyArray<RuleInfo>,
}));

const _rules = {run: (xml: string) => SchematronValidator.validate(xml, _source.schematron)};

const _summary = {run: (xml: string) => XsltTransformer.transform(xml, decompressB64ToJson(summarySef))};
