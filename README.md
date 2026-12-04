# xml-core

Generic XML engines and the pipeline model that chains them:

- XSD validation, by xmllint compiled to WebAssembly, run in a worker in the browser;
- Schematron and XSLT, by SaxonJS on stylesheets compiled to SEF at build time;
- a sanity scan of the raw text, before any parsing;
- pipelines: ordered steps that write their results into a named bag;
- the audit document (`urn:algoreg:audit:v1`): a table-shaped view of an XML document, its schema and its HTML rendering.

## Usage

xml-core builds its own dist: the engines, with SaxonJS and the xmllint worker and WebAssembly binary. It exposes:

| Import or command | What it is |
|---|---|
| `@algonomia/xml-core` | the engines, the pipeline model and the audit format |
| `@algonomia/xml-core/testing` | spec helpers (`evaluateXPath`), Node only |
| `@algonomia/xml-core/asset-types` | the module types of `.xsd`, `.xml` and compiled `.json` imports |
| `@algonomia/xml-core/webpack` | webpack configurations: they inline imported schemas and compiled stylesheets, and leave `@algonomia/xml-core` an import of xml-core's dist |
| `@algonomia/xml-core/vitest` | Vitest settings, with the same asset inlining |
| `xml-core compile-schematrons [source-root]` | compiles every Schematron rule set to SEF, each with its rules catalog |
| `xml-core compile-stylesheets [source-root]` | compiles every XSLT stylesheet to SEF |
| `xml-core format <input.xml> [output.xml] [--tabs] [--indent N]` | indents an XML file |

The webpack and Vitest settings can also compile xml-core's sources into the bundle, as xml-core's own build does.

## Build

```bash
npm run build:all           # every dist below, in Docker
npm run build:browser       # dist/browser (SaxonJS runtime only) and dist/types
npm run build:node          # dist/node (full SaxonJS) and dist/types
npm run build:test-helpers  # dist/test-helpers (spec helpers, Node, full SaxonJS) and dist/types
npm run check               # lint, typecheck and unit tests, in Docker
```

Without Docker, the same steps run locally.

## Browser build

XSD validation runs in a worker that loads a WebAssembly binary. The browser build emits both next to the bundle, named by content hash, to be served from the application's base URL.

With Angular, add the files to the assets of the application's build target, `projects.<app>.architect.build.options.assets` in `angular.json`:

```json
{
    "glob": "{xmllint-worker.*.js,*.wasm}",
    "input": "node_modules/<package>/dist/browser",
    "output": "."
}
```

They are then served next to the application's `index.html`, at its base URL.

The browser build bundles either the full SaxonJS, which can compile XPath at run time, or its runtime alone, about a fifth of the size, which runs compiled stylesheets only. Each build carries its own isolated copy of SaxonJS.

## Errors

An engine that cannot produce a report throws an `XmlEngineError`.

## Tests

```bash
npm test                  # unit tests
npm run test:integration  # two sample pipeline packages on one xml-core, in Node and in an Angular application
```

The integration tests build xml-core's dist, then two sample pipeline packages that use it as any project does: each depends on xml-core, compiles its Schematron rule sets and stylesheets with the `xml-core` command, and bundles with xml-core's webpack settings, importing xml-core's dist. A Node project and an Angular application load both packages on one xml-core, in one process and in one page in Chromium, and check the exact XSD (xmllint), Schematron and XSLT results of valid and invalid documents, the worker and WebAssembly files the page fetches, and the absence of console errors.

## References

- Schematron tutorial: https://www.xml.com/pub/a/2003/11/12/schematron.html
- ISO Schematron: https://schematron.com/
- SchXslt2, Schematron to XSLT 3.0: https://codeberg.org/schxslt/schxslt2
