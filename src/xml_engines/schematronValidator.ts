import {SaxonJS} from "saxonjs";
import {XmlEngineError} from "./xmlEngineError";

export interface SchematronErrors {
    test: string,
    patternId: string,
    xPath: string,
    message: string,
}

export interface RuleInfo {
    patternId: string;
    errorType: string;
    ruleId: string;
    rule: string;
    description: string;
}

// Values for the schematron's schema-level <param>s, keyed by their unprefixed name.
export type TSchematronParameters = Readonly<Record<string, string>>;

export interface NamedSchematron {
    key: string;
    sef: Record<string, unknown>;
    rules?: ReadonlyArray<RuleInfo>;
}

// A ruleset's validation step and catalog step both read from one of these, so neither depends on
// the other.
export class SchematronSource {
    private _schematron?: NamedSchematron;

    constructor(private readonly _build: () => NamedSchematron) {}

    get schematron(): NamedSchematron {
        return this._schematron ??= this._build();
    }
}

export class SchematronValidator {
    private static readonly _FAILED_ASSERT_RE = /<[^>]*failed-assert\b([^>]*)>([\s\S]*?)<\/[^>]*failed-assert>/g;
    private static readonly _ATTR_RE = /([\w-]+)\s*=\s*"([^"]*)"/g;
    private static readonly _TEXT_CONTENT_RE = /<[^>]*text[^>]*>([\s\S]*?)<\/[^>]*text>/;

    static rulesCatalog(schematron: NamedSchematron): Record<string, ReadonlyArray<RuleInfo>> {
        return {[schematron.key]: schematron.rules ?? []};
    }

    static validate(xmlContent: string, {sef}: NamedSchematron, parameters: TSchematronParameters = {}): SchematronErrors[] {
        const report = this._createReport(xmlContent, sef, parameters);
        return this._parseReport(report);
    }

    private static _createReport(xmlContent: string, sef: Record<string, unknown>, parameters: TSchematronParameters): unknown {
        // SaxonJS primes the SEF in place and pools its packages globally. Every SchXSLT ruleset is
        // named "TOP-LEVEL", so a second ruleset transformed later collides with the pooled one
        // ("Invalid hash in SEF"). A fresh clone per transform keeps each one isolated.
        return SaxonJS.transform({
            stylesheetInternal: structuredClone(sef),
            sourceText: xmlContent,
            stylesheetParams: this._stylesheetParams(parameters),
            destination: "serialized"
        }, "sync");
    }

    // SchXslt compiles a schema-level <param> into a no-namespace global xsl:param, which SaxonJS
    // addresses by its EQName.
    private static _stylesheetParams(parameters: TSchematronParameters): Record<string, string> {
        return Object.fromEntries(Object.entries(parameters).map(([name, value]) => [`Q{}${name}`, value]));
    }

    private static readonly _SVRL_ROOT_RE = /<(?:[\w-]+:)?schematron-output\b/;

    private static _parseReport(schematronReport: unknown): SchematronErrors[] {
        const svrl = (schematronReport as {principalResult?: unknown} | null | undefined)?.principalResult;
        if (typeof svrl !== 'string' || !this._SVRL_ROOT_RE.test(svrl)) {
            throw new XmlEngineError('schematron', 'SaxonJS returned no SVRL report.');
        }
        return this._extractFailedAsserts(svrl);
    }

    private static _extractFailedAsserts(svrl: string): SchematronErrors[] {
        const results: SchematronErrors[] = [];
        let match;
        this._FAILED_ASSERT_RE.lastIndex = 0;
        while ((match = this._FAILED_ASSERT_RE.exec(svrl)) !== null) {
            const attributes = this._extractAttributes(match[1]);
            results.push({
                test: attributes['test'] ?? '',
                patternId: attributes['patternId'] ?? '',
                xPath: this._subjectPath(attributes),
                message: this._extractTextContent(match[2]),
            });
        }
        this._FAILED_ASSERT_RE.lastIndex = 0;
        return results;
    }

    // @location is computed from a node, so a rule about an element the document omits reports no
    // position at all. Such an assertion states the path that element would occupy in @role.
    private static _subjectPath(attributes: Record<string, string>): string {
        const declared = attributes['role'] ?? '';
        return declared.startsWith('/') ? declared : attributes['location'] ?? '';
    }

    private static _extractAttributes(attributeString: string): Record<string, string> {
        const attrs: Record<string, string> = {};
        let match;
        while ((match = this._ATTR_RE.exec(attributeString)) !== null) {
            attrs[match[1]] = match[2];
        }
        this._ATTR_RE.lastIndex = 0;
        return attrs;
    }

    private static _extractTextContent(body: string): string {
        return this._TEXT_CONTENT_RE.exec(body)?.[1]?.trim() ?? '';
    }
}
