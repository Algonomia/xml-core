// Pre-parse compliance scanner for submission XML. It enforces the LIDES/DGFiP "sanitation" rules and
// nothing else: a closed set of characters forbidden inside data values, plus four kinds of content
// a submission XML must never embed. It only collects violations — no transformation is applied.
//
// The character checks are scoped to DATA VALUES (element text content and attribute values), per
// the spec wording "valeurs de propriétés XML (à l'intérieur des balises de données)". Only genuine
// element tags, the XML/processing-instruction declarations, and namespace/schema-location
// declarations are exempt, so the structural "<", ">" and namespace URIs every file legitimately
// contains are never flagged. Comments are NOT exempt: a comment is not a tag, and its "<!--"/"-->"
// delimiters are themselves built from forbidden characters ("<", "--", ">"), so the whole comment
// span is scanned as data.
//
// Namespace and schema-location declarations are the only places every XML format holds a URI by
// design. Where a *schema* requires one — an XBRL "xlink:href", an anyURI-typed element — the
// places are read from that schema (see forSchema), so this scanner holds no format knowledge itself.

import {XsdUriLocations} from "./xsdUriLocations";
import type {NamedXSD} from "./xsdValidator";

const _SANITY_RULES = {
    // Deterministic → 'error'.
    DOUBLE_DASH:   {severity: 'error',      message: 'Forbidden double dash "--" inside a data value.'},
    HASH:          {severity: 'error',      message: 'Forbidden hash "#" inside a data value.'},
    SLASH_STAR:    {severity: 'error',      message: 'Forbidden sequence "/*" inside a data value.'},
    NUMERIC_REF:   {severity: 'error',      message: 'Forbidden character reference starting with "&#" inside a data value.'},
    AMPERSAND:     {severity: 'error',      message: 'Forbidden bare "&" inside a data value. Only the "&amp;" substitution is allowed.'},
    LESS_THAN:     {severity: 'error',      message: 'Forbidden bare "<" inside a data value. Only the "&lt;" substitution is allowed.'},
    GREATER_THAN:  {severity: 'error',      message: 'Forbidden bare ">" inside a data value. Only the "&gt;" substitution is allowed.'},
    // Heuristic → 'suspicious' (review before reject).
    HYPERLINK:     {severity: 'suspicious', message: 'Forbidden hyperlink found in a data value.'},
    JAVASCRIPT:    {severity: 'suspicious', message: 'Forbidden JavaScript component found in the XML file.'},
    EXECUTABLE:    {severity: 'suspicious', message: 'Forbidden embedded executable file found in the XML file.'},
    ARCHIVE:       {severity: 'suspicious', message: 'Forbidden embedded compressed archive found in the XML file.'},
} as const;

export type TSanityCode = keyof typeof _SANITY_RULES;
export type TSanitySeverity = typeof _SANITY_RULES[TSanityCode]['severity'];

export type TSanityViolation = {
    code: TSanityCode;
    severity: TSanitySeverity;
    message: string;
    line: number;
};

export type TSanityReport = {
    violations: TSanityViolation[];
};

// Attributes and elements that hold a URI because their schema types them that way. HYPERLINK is
// not reported there, and nothing else changes. An unprefixed name matches any prefix ("href"
// covers "xlink:href"), a prefixed one matches as written.
export type TUriLocations = {
    attributes?: ReadonlyArray<string>;
    elements?: ReadonlyArray<string>;
};

// A comment's owner is null: it belongs to no element or attribute.
type TValueOwner = {kind: 'element' | 'attribute'; name: string} | null;

type TDataRun = {text: string; offset: number; owner: TValueOwner};

type TInternalViolation = TSanityViolation & {_offset: number};

const _LT = 0x3C;
const _GT = 0x3E;
const _AMP = 0x26;
const _HASH = 0x23;
const _DASH = 0x2D;
const _SLASH = 0x2F;
const _STAR = 0x2A;
const _BANG = 0x21;
const _QUEST = 0x3F;
const _EQ = 0x3D;
const _DQUOTE = 0x22;
const _SQUOTE = 0x27;
const _LF = 0x0A;
const _COLON = 0x3A;
const _UNDERSCORE = 0x5F;

// Longest text that can precede a namespace URI in an escaped declaration: 'xmlns:' + a prefix + the
// spacing, '=' and quote around it.
const _XMLNS_DECL_MAX_LENGTH = 64;

export class SanityValidator {
    static run(xmlContent: string, uriLocations: TUriLocations = {}): TSanityReport {
        const lineBreakOffsets = this._lineBreakOffsets(xmlContent);
        const found: TInternalViolation[] = [];
        for (const run of this._extractDataRuns(xmlContent)) {
            this._scanDataRun(run, uriLocations, lineBreakOffsets, found);
        }
        this._scanJavaScript(xmlContent, lineBreakOffsets, found);
        this._scanExecutablesAndArchives(xmlContent, lineBreakOffsets, found);
        return {violations: this._finalize(found)};
    }

    // The sanity step a pipeline runs when a schema governs the document: the URI-typed places are
    // read from that schema, so a hyperlink it requires is never reported and nothing has to be
    // restated here. The schema is taken lazily — a pipeline that skips XSD validation should not
    // load one until the step actually runs.
    static forSchema(schema: () => NamedXSD): {run(xmlContent: string): TSanityReport} {
        return {run: (xmlContent: string) => this.run(xmlContent, XsdUriLocations.of(schema()))};
    }

    // A "<" that does not start a tag is treated as data: an unescaped "<", which the LESS_THAN
    // check then flags.
    private static _extractDataRuns(xml: string): TDataRun[] {
        const runs: TDataRun[] = [];
        const openElements: string[] = [];
        const n = xml.length;
        let i = 0;
        let textStart = 0;
        const flushText = (end: number) => {
            if (end > textStart) {
                runs.push({text: xml.slice(textStart, end), offset: textStart, owner: this._innermost(openElements)});
            }
        };
        while (i < n) {
            if (xml.charCodeAt(i) === _LT && this._startsMarkup(xml, i)) {
                flushText(i);
                i = this._consumeMarkup(xml, i, runs, openElements);
                textStart = i;
            } else {
                i++;
            }
        }
        flushText(n);
        return runs;
    }

    private static _innermost(openElements: ReadonlyArray<string>): TValueOwner {
        const name = openElements[openElements.length - 1];
        return name === undefined ? null : {kind: 'element', name};
    }

    private static _startsMarkup(xml: string, i: number): boolean {
        const next = xml.charCodeAt(i + 1);
        return next === _BANG || next === _QUEST || next === _SLASH || this._isNameStart(next);
    }

    private static _consumeMarkup(xml: string, i: number, runs: TDataRun[], openElements: string[]): number {
        const next = xml.charCodeAt(i + 1);
        if (next === _BANG) {
            if (xml.startsWith('<!--', i)) return this._consumeComment(xml, i, runs);
            if (xml.startsWith('<![CDATA[', i)) return this._consumeCData(xml, i, runs, this._innermost(openElements));
            return this._consumeUntil(xml, i + 2, '>'); // declaration
        }
        if (next === _QUEST) return this._consumeUntil(xml, i + 2, '?>');
        return this._consumeTag(xml, i, runs, openElements);
    }

    private static _consumeUntil(xml: string, from: number, marker: string): number {
        const idx = xml.indexOf(marker, from);
        return idx === -1 ? xml.length : idx + marker.length;
    }

    // A comment is not a tag: its "<!--"/"-->" delimiters are built from forbidden characters and any
    // "--" inside one is illegal too. It is consumed as a unit (so an inner "<b>" is not mistaken for
    // a tag) but its whole span — delimiters included — is emitted as data so every forbidden
    // character is flagged.
    private static _consumeComment(xml: string, i: number, runs: TDataRun[]): number {
        const close = xml.indexOf('-->', i + 4);
        const end = close === -1 ? xml.length : close + 3;
        runs.push({text: xml.slice(i, end), offset: i, owner: null});
        return end;
    }

    // A CDATA section escapes markup but still carries a data value, so its content is scanned like
    // element text (the same forbidden characters — "--", "<", "&", … — apply inside it).
    private static _consumeCData(xml: string, i: number, runs: TDataRun[], owner: TValueOwner): number {
        const contentStart = i + 9; // past "<![CDATA["
        const close = xml.indexOf(']]>', contentStart);
        const contentEnd = close === -1 ? xml.length : close;
        runs.push({text: xml.slice(contentStart, contentEnd), offset: contentStart, owner});
        return close === -1 ? xml.length : close + 3;
    }

    private static _consumeTag(xml: string, i: number, runs: TDataRun[], openElements: string[]): number {
        const n = xml.length;
        let j = i + 1;
        const isClosing = xml.charCodeAt(j) === _SLASH;
        if (isClosing) j++;
        const nameStart = j;
        while (j < n && this._isNameChar(xml.charCodeAt(j))) j++;
        const name = xml.slice(nameStart, j);
        while (j < n) {
            const c = xml.charCodeAt(j);
            if (c === _GT) {
                this._trackNesting(openElements, name, isClosing);
                return j + 1;
            }
            if (c === _SLASH && xml.charCodeAt(j + 1) === _GT) return j + 2; // "/>" — opens and closes, no text
            if (this._isWhitespace(c) || c === _SLASH || c === _EQ) { j++; continue; }
            j = this._consumeAttribute(xml, j, runs);
        }
        return n;
    }

    // An end tag that does not match the innermost open element is ignored: unwinding on it would
    // misattribute the text that follows to a wrong depth.
    private static _trackNesting(openElements: string[], name: string, isClosing: boolean): void {
        if (!isClosing) {
            openElements.push(name);
            return;
        }
        if (openElements[openElements.length - 1] === name) openElements.pop();
    }

    private static _consumeAttribute(xml: string, j: number, runs: TDataRun[]): number {
        const n = xml.length;
        const nameStart = j;
        while (j < n && !this._isWhitespace(xml.charCodeAt(j)) && xml.charCodeAt(j) !== _EQ && xml.charCodeAt(j) !== _GT) j++;
        const name = xml.slice(nameStart, j);
        while (j < n && this._isWhitespace(xml.charCodeAt(j))) j++;
        if (xml.charCodeAt(j) !== _EQ) return j;
        j++;
        while (j < n && this._isWhitespace(xml.charCodeAt(j))) j++;
        const quote = xml.charCodeAt(j);
        if (quote !== _DQUOTE && quote !== _SQUOTE) return j; // unquoted/missing value — not scannable
        const valueStart = j + 1;
        let k = valueStart;
        while (k < n && xml.charCodeAt(k) !== quote) k++;
        if (!this._isStructuralAttribute(name)) {
            runs.push({text: xml.slice(valueStart, k), offset: valueStart, owner: {kind: 'attribute', name}});
        }
        return k < n ? k + 1 : n;
    }

    // Namespace and schema-location declarations carry URIs by design, not data values.
    private static _isStructuralAttribute(name: string): boolean {
        return name === 'xmlns'
            || name.startsWith('xmlns:')
            || name === 'schemaLocation'
            || name.endsWith(':schemaLocation')
            || name === 'noNamespaceSchemaLocation'
            || name.endsWith(':noNamespaceSchemaLocation');
    }

    private static _scanDataRun(
        run: TDataRun,
        uriLocations: TUriLocations,
        lineBreakOffsets: number[],
        found: TInternalViolation[],
    ): void {
        const {text, offset} = run;
        let p = 0;
        while (p < text.length) {
            const hit = this._dataCharViolationAt(text, p);
            if (hit.code) found.push(this._violation(hit.code, offset + p, lineBreakOffsets));
            p += hit.length;
        }
        if (this._isUriLocation(run.owner, uriLocations)) return;
        for (const m of text.matchAll(this._LINK_RE)) {
            const at = m.index ?? 0;
            if (this._isNamespaceValue(text, at)) continue;
            found.push(this._violation('HYPERLINK', offset + at, lineBreakOffsets));
        }
    }

    private static _isUriLocation(owner: TValueOwner, uriLocations: TUriLocations): boolean {
        if (owner === null) return false;
        const declared = owner.kind === 'element' ? uriLocations.elements : uriLocations.attributes;
        return declared?.some((d) => this._matchesName(owner.name, d)) ?? false;
    }

    private static _matchesName(written: string, declared: string): boolean {
        if (declared.includes(':')) return written === declared;
        return written === declared || written.endsWith(`:${declared}`);
    }

    // Escaped markup — an XBRL text block, an XHTML fragment in a data value — carries its namespace
    // declarations as ordinary text, and a namespace URI is no more a hyperlink there than in a real
    // xmlns attribute.
    private static _isNamespaceValue(text: string, at: number): boolean {
        return this._XMLNS_DECL_RE.test(text.slice(Math.max(0, at - _XMLNS_DECL_MAX_LENGTH), at));
    }

    // The returned length lets the caller skip past allowed entities and two-char sequences.
    private static _dataCharViolationAt(s: string, p: number): {code: TSanityCode | null; length: number} {
        const c = s.charCodeAt(p);
        switch (c) {
            case _AMP:
                if (s.startsWith('&amp;', p)) return {code: null, length: 5};
                if (s.startsWith('&lt;', p)) return {code: null, length: 4};
                if (s.startsWith('&gt;', p)) return {code: null, length: 4};
                if (s.charCodeAt(p + 1) === _HASH) return {code: 'NUMERIC_REF', length: 2};
                return {code: 'AMPERSAND', length: 1};
            case _HASH: return {code: 'HASH', length: 1};
            case _LT: return {code: 'LESS_THAN', length: 1};
            case _GT: return {code: 'GREATER_THAN', length: 1};
            case _DASH: return s.charCodeAt(p + 1) === _DASH ? {code: 'DOUBLE_DASH', length: 2} : {code: null, length: 1};
            case _SLASH: return s.charCodeAt(p + 1) === _STAR ? {code: 'SLASH_STAR', length: 2} : {code: null, length: 1};
            default: return {code: null, length: 1};
        }
    }

    private static _scanJavaScript(xml: string, lineBreakOffsets: number[], found: TInternalViolation[]): void {
        for (const m of xml.matchAll(this._JS_RE)) {
            found.push(this._violation('JAVASCRIPT', m.index ?? 0, lineBreakOffsets));
        }
    }

    private static _scanExecutablesAndArchives(xml: string, lineBreakOffsets: number[], found: TInternalViolation[]): void {
        for (const m of xml.matchAll(this._EXE_EXT_RE)) {
            found.push(this._violation('EXECUTABLE', m.index ?? 0, lineBreakOffsets));
        }
        for (const m of xml.matchAll(this._ARCHIVE_EXT_RE)) {
            found.push(this._violation('ARCHIVE', m.index ?? 0, lineBreakOffsets));
        }
        for (const m of xml.matchAll(this._BASE64_RE)) {
            const type = this._magicType(this._decodeBase64Prefix(m[0], 8));
            if (type) found.push(this._violation(type, m.index ?? 0, lineBreakOffsets));
        }
    }

    private static readonly _LINK_RE = /(?:https?|ftps?):\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|\bwww\.[a-z0-9.-]+\.[a-z]{2,}[^\s"'<>]*/gi;
    private static readonly _XMLNS_DECL_RE = /xmlns(?::[\w.-]+)?\s*=\s*(?:["']|&quot;|&apos;)$/;
    private static readonly _JS_RE = /<script\b|<\/script>|javascript:|\son[a-z]+\s*=\s*["']|\beval\s*\(|<iframe\b|new\s+Function\s*\(/gi;
    private static readonly _EXE_EXT_RE = /\.(?:exe|dll|bat|cmd|scr|msi|ps1|sh|bash|vbs|wsf|jar)\b/gi;
    private static readonly _ARCHIVE_EXT_RE = /\.(?:zip|gz|gzip|tgz|tar|rar|7z|bz2|xz|cab|arj|lzh|lzma)\b/gi;
    private static readonly _BASE64_RE = /[A-Za-z0-9+/]{20,}={0,2}/g;

    // Leading bytes that identify an executable or a compressed archive, regardless of how the blob
    // is wrapped. Only the prefix is decoded, so this stays cheap even for large embedded blobs.
    private static readonly _MAGICS: ReadonlyArray<{bytes: ReadonlyArray<number>; type: 'EXECUTABLE' | 'ARCHIVE'}> = [
        {bytes: [0x4D, 0x5A], type: 'EXECUTABLE'},                   // MZ — DOS/PE
        {bytes: [0x7F, 0x45, 0x4C, 0x46], type: 'EXECUTABLE'},       // ELF
        {bytes: [0xCA, 0xFE, 0xBA, 0xBE], type: 'EXECUTABLE'},       // Mach-O fat / Java class
        {bytes: [0xFE, 0xED, 0xFA, 0xCE], type: 'EXECUTABLE'},       // Mach-O 32-bit
        {bytes: [0xFE, 0xED, 0xFA, 0xCF], type: 'EXECUTABLE'},       // Mach-O 64-bit
        {bytes: [0x50, 0x4B, 0x03, 0x04], type: 'ARCHIVE'},          // ZIP
        {bytes: [0x50, 0x4B, 0x05, 0x06], type: 'ARCHIVE'},          // ZIP (empty)
        {bytes: [0x50, 0x4B, 0x07, 0x08], type: 'ARCHIVE'},          // ZIP (spanned)
        {bytes: [0x1F, 0x8B], type: 'ARCHIVE'},                      // GZIP
        {bytes: [0x52, 0x61, 0x72, 0x21], type: 'ARCHIVE'},          // RAR
        {bytes: [0x37, 0x7A, 0xBC, 0xAF], type: 'ARCHIVE'},          // 7z
        {bytes: [0x42, 0x5A, 0x68], type: 'ARCHIVE'},                // BZh — bzip2
        {bytes: [0xFD, 0x37, 0x7A, 0x58, 0x5A], type: 'ARCHIVE'},    // XZ
    ];

    private static _magicType(bytes: number[]): 'EXECUTABLE' | 'ARCHIVE' | null {
        for (const {bytes: sig, type} of this._MAGICS) {
            if (sig.length <= bytes.length && sig.every((b, k) => bytes[k] === b)) return type;
        }
        return null;
    }

    private static readonly _B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    private static readonly _B64_LOOKUP: ReadonlyArray<number> = SanityValidator._buildBase64Lookup();
    private static _buildBase64Lookup(): number[] {
        const lookup = new Array<number>(128).fill(-1);
        for (let v = 0; v < this._B64_ALPHABET.length; v++) lookup[this._B64_ALPHABET.charCodeAt(v)] = v;
        return lookup;
    }

    private static _decodeBase64Prefix(b64: string, maxBytes: number): number[] {
        const bytes: number[] = [];
        let buffer = 0;
        let bits = 0;
        for (let k = 0; k < b64.length && bytes.length < maxBytes; k++) {
            const value = this._B64_LOOKUP[b64.charCodeAt(k)] ?? -1;
            if (value < 0) break; // padding or non-alphabet char ends the prefix
            buffer = (buffer << 6) | value;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                bytes.push((buffer >> bits) & 0xFF);
            }
        }
        return bytes;
    }

    private static _violation(code: TSanityCode, offset: number, lineBreakOffsets: number[]): TInternalViolation {
        const rule = _SANITY_RULES[code];
        return {code, severity: rule.severity, message: rule.message, line: this.lineAt(lineBreakOffsets, offset), _offset: offset};
    }

    // Overlapping content regexes can report the same code at the same offset.
    private static _finalize(found: TInternalViolation[]): TSanityViolation[] {
        const seen = new Set<string>();
        const unique: TInternalViolation[] = [];
        for (const v of found) {
            const key = `${v.code} ${v._offset}`;
            if (seen.has(key)) continue;
            seen.add(key);
            unique.push(v);
        }
        unique.sort((a, b) => a._offset - b._offset || a.code.localeCompare(b.code));
        return unique.map((v) => ({code: v.code, severity: v.severity, message: v.message, line: v.line}));
    }

    private static _lineBreakOffsets(xml: string): number[] {
        const offsets: number[] = [];
        for (let i = 0; i < xml.length; i++) {
            if (xml.charCodeAt(i) === _LF) offsets.push(i);
        }
        return offsets;
    }

    private static _isNameStart(c: number): boolean {
        return (c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A) || c === _UNDERSCORE || c === _COLON || c > 0x7F;
    }

    private static _isNameChar(c: number): boolean {
        return this._isNameStart(c) || (c >= 0x30 && c <= 0x39) || c === _DASH || c === 0x2E; // digits, '-', '.'
    }

    private static _isWhitespace(c: number): boolean {
        return c === 0x20 || c === 0x09 || c === _LF || c === 0x0D;
    }

    // lineBreakOffsets is ascending, so binary-search the number of line breaks strictly before
    // `offset`. That count + 1 is the 1-based line.
    static lineAt(lineBreakOffsets: ReadonlyArray<number>, offset: number): number {
        let lo = 0;
        let hi = lineBreakOffsets.length;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (lineBreakOffsets[mid] < offset) lo = mid + 1;
            else hi = mid;
        }
        return lo + 1;
    }
}
