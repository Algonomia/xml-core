import {XMLFileInfo, XMLValidationResult, validateXML} from "xmllint-wasm";
import {XmlEngineError} from "./xmlEngineError";

export interface XSDErrors {
    message: string,
    line: number,
    file: string,
}

export interface NamedXSD {
    xsd: XMLFileInfo;
    deps?: ReadonlyArray<XMLFileInfo>;
}

export class XsdValidator {
    static async validate(xmlContent: string, {xsd, deps}: NamedXSD): Promise<XSDErrors[]> {
        const report = await this._getReport(xmlContent, xsd, deps);
        return this._parseReport(report);
    }

    private static async _getReport(
        xmlContent: string,
        xsd: XMLFileInfo,
        deps?: ReadonlyArray<XMLFileInfo>,
    ): Promise<XMLValidationResult> {
        const xmlFiles = [{
            fileName: 'document.xml',
            contents: xmlContent
        }];
        return validateXML({
            xml: xmlFiles,
            schema: [xsd],
            preload: deps ? [...deps] : []
        });
    }

    private static _parseReport(xsdReport: XMLValidationResult | undefined): XSDErrors[] {
        if (!xsdReport || !Array.isArray(xsdReport.errors)) {
            throw new XmlEngineError('xsd', 'xmllint returned no report.');
        }
        if (!xsdReport.valid && xsdReport.errors.length === 0) {
            throw new XmlEngineError('xsd', `xmllint rejected the document without reporting why: ${xsdReport.rawOutput}`);
        }
        return xsdReport.errors.map(e => ({
            message: e.message,
            line: e.loc?.lineNumber ?? -1,
            file: e.loc?.fileName ?? '',
        }));
    }
}
