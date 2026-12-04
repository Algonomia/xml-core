import {XsdValidator, type NamedXSD} from "../xml_engines/xsdValidator";
import {decompressB64ToString} from "../decompress/decompressXml";
import schema from "./assets/audit-tables.xsd";

// The audit document (urn:algoreg:audit:v1) every declaration's audit stylesheet produces.
export class AuditXsdValidator {
    private static _xsd?: NamedXSD;

    static get xsd(): NamedXSD {
        return (this._xsd ??= {
            xsd: {fileName: 'audit-tables.xsd', contents: decompressB64ToString(schema)},
        });
    }

    static run(xml: string) {
        return XsdValidator.validate(xml, this.xsd);
    }
}
