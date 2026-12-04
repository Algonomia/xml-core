// Reads a schema and reports which attributes and elements it types as a URI. That is what makes a
// hyperlink necessary rather than suspect: an "xbrli:identifier" must carry a "scheme" URI and an
// XBRL instance must point at its taxonomy through "xlink:href" because their schemas say so, and
// the same question has a different answer for every other format. Deriving the answer here keeps
// it correct when a schema is replaced, which a list written by hand would not be.
//
// A URI type is reached in three ways, all of them resolved: declared inline
// (type="xs:anyURI"), restricted or extended inline (<restriction base="anyURI"/>), or named once
// and referenced later (type="xbrli:anyURIItemType"). Prefixes are ignored — a schema binds them to
// namespaces however it likes, and a local name is enough to follow the chain within one document
// set.

import type {NamedXSD} from "./xsdValidator";
import type {TUriLocations} from "./sanityValidator";

const _ANY_URI = 'anyURI';

// Named declarations, in document order. Everything between one and the next belongs to it, so a
// nested declaration ends its parent's span — which is what puts <restriction base="anyURI"/> with
// the attribute that carries it rather than with the type it sits in.
const _DECLARATION_RE = /<(?:[\w.-]+:)?(attribute|element|simpleType|complexType)\b[^>]*\bname="([^"]+)"/g;
const _TYPE_REF_RE = /\b(?:type|base)="(?:[\w.-]+:)?([^"]+)"/g;

type TDeclaration = {kind: string; name: string; body: string};

export class XsdUriLocations {
    private static readonly _cache = new WeakMap<NamedXSD, TUriLocations>();

    static of(schema: NamedXSD): TUriLocations {
        const cached = this._cache.get(schema);
        if (cached) return cached;
        const derived = this._derive([schema.xsd, ...(schema.deps ?? [])].map((file) => this._text(file.contents)));
        this._cache.set(schema, derived);
        return derived;
    }

    private static _text(contents: string | Uint8Array): string {
        return typeof contents === 'string' ? contents : new TextDecoder().decode(contents);
    }

    private static _derive(schemas: ReadonlyArray<string>): TUriLocations {
        const declarations = schemas.flatMap((schema) => this._declarations(schema));
        const uriTypes = new Set<string>([_ANY_URI]);
        const attributes = new Set<string>();
        const elements = new Set<string>();
        // A type can be named after the declaration that uses it, so resolution repeats until a pass
        // adds nothing. The sets only grow and the names are finite, so it terminates.
        for (let isGrowing = true; isGrowing;) {
            isGrowing = false;
            for (const {kind, name, body} of declarations) {
                if (!this._referencesUriType(body, uriTypes)) continue;
                const known = kind === 'attribute' ? attributes : kind === 'element' ? elements : uriTypes;
                if (known.has(name)) continue;
                known.add(name);
                isGrowing = true;
            }
        }
        return {attributes: [...attributes], elements: [...elements]};
    }

    private static _declarations(schema: string): TDeclaration[] {
        const heads = [...schema.matchAll(_DECLARATION_RE)];
        return heads.map((head, k) => ({
            kind: head[1],
            name: head[2],
            body: schema.slice(head.index ?? 0, heads[k + 1]?.index ?? schema.length),
        }));
    }

    private static _referencesUriType(body: string, uriTypes: ReadonlySet<string>): boolean {
        for (const reference of body.matchAll(_TYPE_REF_RE)) {
            if (uriTypes.has(reference[1])) return true;
        }
        return false;
    }
}
