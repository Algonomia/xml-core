import {SaxonJS} from "saxonjs";
import {XmlEngineError} from "./xmlEngineError";

export class XsltTransformer {
    static transform(xmlContent: string, sef: Record<string, unknown>): string {
        const result = SaxonJS.transform({
            stylesheetInternal: structuredClone(sef),
            sourceText: xmlContent,
            destination: "serialized",
        }, "sync");
        const output = (result as {principalResult?: unknown} | null | undefined)?.principalResult;
        if (typeof output !== 'string') {
            throw new XmlEngineError('xslt', 'SaxonJS returned no serialized result.');
        }
        return output;
    }
}
