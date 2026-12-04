
interface SaxonJSStatic {
    transform(options: {
        stylesheetInternal: Record<string, unknown>;
        sourceText: string;
        destination: string;
    }, mode: string): unknown;
}

// Neither distribution ships types, and both assign the processor to module.exports.
declare module 'saxonjs-he' {
    const SaxonJS: SaxonJSStatic;
    export default SaxonJS;
}

// Webpack alias for the vendored browser build of SaxonJS3.
declare module 'saxonjs-browser' {
    const SaxonJS: SaxonJSStatic;
    export default SaxonJS;
}
