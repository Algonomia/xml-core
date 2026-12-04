export type TXmlEngine = 'xsd' | 'schematron' | 'xslt';

// An engine that produced no usable report. Reading that as "no errors" would declare an unchecked
// document valid, so it is raised instead.
export class XmlEngineError extends Error {
    constructor(readonly engine: TXmlEngine, message: string) {
        super(`[${engine}] ${message}`);
        this.name = 'XmlEngineError';
    }
}
