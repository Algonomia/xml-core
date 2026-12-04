import {XsltTransformer} from "../xml_engines/xsltTransformer";
import {decompressB64ToJson} from "../decompress/decompressXml";
import sefBase64 from "./assets/audit-to-html.sef.json";

// Renders any audit document as a standalone HTML page.
export class AuditToHtmlTransformer {
    private static _sef?: Record<string, unknown>;

    private static get sef(): Record<string, unknown> {
        return (this._sef ??= decompressB64ToJson(sefBase64));
    }

    static run(xml: string): string {
        return XsltTransformer.transform(xml, this.sef);
    }
}
