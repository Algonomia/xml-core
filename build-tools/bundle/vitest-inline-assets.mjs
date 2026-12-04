// Vitest/Vite counterpart of inline-assets-loader.cjs: lets specs import source modules directly (no
// dependence on a webpack-built dist bundle). Asset files are gzipped and base64 encoded, the
// format the runtime decompressors (decompressB64ToString / decompressB64ToJson) expect.
//
// Vite's own JSON plugin runs after this one and parses .json output as JSON, so for those we emit
// a bare JSON string literal (which it turns back into the base64 string); for .xsd/.xml we emit an
// ES module exporting that same base64 string.
import {gzipSync} from 'node:zlib';

const ASSET_RE = /\.(xsd|xml)$|assets[\\/].+\.json$/;

export function inlineCompressedAssets() {
    return {
        name: 'inline-compressed-assets',
        enforce: 'pre',
        transform(source, id) {
            if (!ASSET_RE.test(id)) return null;
            const base64 = JSON.stringify(gzipSync(source).toString('base64'));
            return {code: id.endsWith('.json') ? base64 : `export default ${base64};`, map: null};
        },
    };
}
