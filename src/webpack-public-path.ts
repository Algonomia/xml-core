// The embedding app serves the emitted chunks — the XSD worker and its wasm — from its own base
// URL. Setting the public path at runtime is also what stops webpack baking those chunk URLs into
// the bundle as `new URL("<chunk>.js", import.meta.url)`, which the embedding bundler resolves to
// the file:// path of the machine that built dist/browser.
declare let __webpack_public_path__: string;

// '.' rather than document.baseURI itself, which is the page URL when there is no <base> element.
// Assigning webpack's free variable is the whole point: webpack rewrites it, nothing reads it here.
// eslint-disable-next-line prefer-const, @typescript-eslint/no-unused-vars
__webpack_public_path__ = new URL('.', document.baseURI).href;

export {};
