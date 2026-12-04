// Webpack configurations for xml-core's own dists and for the repositories that use its engines.
// The repository passes its own root and a unique name.
//
// xmlCore picks how "@algonomia/xml-core" is reached:
//   'source' (default) compiles xml-core's TypeScript sources, with their own SaxonJS copy, into the
//            bundle. xml-core builds its own dists this way.
//   'dist'   leaves "@algonomia/xml-core" an import, resolved at run time to xml-core's own dist,
//            with the engines, the xmllint worker and its WebAssembly binary. None of it is
//            compiled or copied again.
//
// usage (webpack.node.cjs / webpack.browser.cjs):
//   const {createNodeConfig} = require('@algonomia/xml-core/webpack');
//   module.exports = createNodeConfig({root: __dirname, uniqueName: 'my-pipelines', xmlCore: 'dist'});
const path = require('path');

const XML_CORE_ROOT = path.resolve(__dirname, '../..');
const XML_CORE_ENTRY = path.join(XML_CORE_ROOT, 'src/index.ts');
const INLINE_ASSETS_LOADER = path.join(__dirname, 'inline-assets-loader.cjs');
const SAXON_DIR = path.join(__dirname, '../vendor/SaxonJS-3.0.0-beta2');
const SAXON_PATCH_LOADER = path.join(__dirname, 'saxonjs-shim-loader.cjs');

// Imported at run time from xml-core's dist.
const XML_CORE_EXTERNAL = {externals: {'@algonomia/xml-core': '@algonomia/xml-core'}};

// outDir: where index.js goes, relative to root.
function createNodeConfig({root, uniqueName, entry = './src/index.ts', xmlCore = 'source', outDir = 'dist/node'}) {
    const xmlCoreNode = {
        source: () => _nodeFromSource(root),
        dist: () => XML_CORE_EXTERNAL,
    };
    _assertMode(xmlCore, xmlCoreNode);
    return _merge(root, _common({root, uniqueName}), {
        target: 'node',
        entry,
        output: {
            path: path.join(root, outDir),
            filename: 'index.js',
        },
        // CommonJS-only and stateless: bundling them would force an interop wrapper around the whole
        // graph that defeats scope hoisting. They are dependencies of xml-core, installed with it.
        externals: {
            'xmllint-wasm': 'xmllint-wasm',
            'pako': 'pako',
        },
    }, xmlCoreNode[xmlCore]());
}

function _nodeFromSource(root) {
    const {BannerPlugin} = require(require.resolve('webpack', {paths: [root]}));
    return {
        resolve: {
            alias: {
                '@algonomia/xml-core': XML_CORE_ENTRY,
                'saxonjs': path.join(XML_CORE_ROOT, 'saxonjs-dual/saxonjs.node.ts'),
            },
            fallback: {fs: false},
        },
        module: {
            // SaxonJS is bundled rather than imported, and isolated: its Node build binds HostPlatform
            // and abstractNode as implicit globals, so a second copy loaded in the same process (another
            // pipeline package, another version) rebinds them under the first, whose schematron then
            // silently reports no failed assertion. The shim makes them local to this copy. Left
            // unparsed, it loads Node built-ins through the require the banner provides.
            noParse: /SaxonJS3N\.js$/,
            rules: [
                {test: /SaxonJS3N\.js$/, use: SAXON_PATCH_LOADER},
            ],
        },
        plugins: [
            new BannerPlugin({
                raw: true,
                entryOnly: true,
                banner: "import {createRequire as __xmlCoreCreateRequire} from 'node:module';\nconst require = __xmlCoreCreateRequire(import.meta.url);",
            }),
        ],
    };
}

function _assertMode(xmlCore, modes) {
    if (!Object.hasOwn(modes, xmlCore)) {
        throw new Error(`xmlCore must be one of ${Object.keys(modes).join(', ')}, got "${xmlCore}".`);
    }
}

// saxon: 'full' bundles SaxonJS3.js (2.4 MB, can compile XPath at run time); 'runtime' bundles
// SaxonJS3.rt.js (0.5 MB, runs precompiled SEF only), enough when every stylesheet and schematron
// is compiled at build time.
const SAXON_BUILDS = {full: 'SaxonJS3.js', runtime: 'SaxonJS3.rt.js'};

// saxon applies to 'source' only: with 'dist', the SaxonJS build is the one xml-core's browser dist
// bundles, the runtime, since everything it runs is compiled at build time.
function createBrowserConfig({root, uniqueName, entry = './src/index.ts', saxon, xmlCore = 'source'}) {
    const xmlCoreBrowser = {
        source: () => _browserFromSource(entry, saxon ?? 'full'),
        dist: () => _browserFromDist(entry, saxon),
    };
    _assertMode(xmlCore, xmlCoreBrowser);
    return _merge(root, _common({root, uniqueName}), {
        target: 'web',
        output: {
            path: path.join(root, 'dist/browser'),
            filename: 'index.js',
            // The entry stays an ES module but chunk loading must not: the ESM loader derives every
            // chunk URL from import.meta.url, which a consumer's bundler inlines as the build
            // machine's file:// path, and the XSD worker then fails to construct.
            publicPath: '',
            chunkLoading: 'jsonp',
            chunkFormat: 'array-push',
            // Content-hashed so that two packages bundling different xml-core versions can be served
            // from the same folder without one silently overwriting the other's worker. The wasm is
            // content-hashed by default, so identical versions share one file.
            chunkFilename: 'xmllint-worker.[contenthash].js',
            assetModuleFilename: '[contenthash][ext]',
        },
        // The consuming app bundles this library again: browser size and runtime-chunk hints don't
        // apply to it.
        performance: {hints: false},
    }, xmlCoreBrowser[xmlCore]());
}

function _browserFromSource(entry, saxon) {
    if (!Object.hasOwn(SAXON_BUILDS, saxon)) {
        throw new Error(`saxon must be one of ${Object.keys(SAXON_BUILDS).join(', ')}, got "${saxon}".`);
    }
    return {
        // Separate entry rather than an import of the index: sideEffects: false would drop it.
        entry: [path.join(XML_CORE_ROOT, 'src/webpack-public-path.ts'), entry],
        resolve: {
            alias: {
                '@algonomia/xml-core': XML_CORE_ENTRY,
                'saxonjs': path.join(XML_CORE_ROOT, 'saxonjs-dual/saxonjs.browser.ts'),
                'saxonjs-browser': path.join(SAXON_DIR, SAXON_BUILDS[saxon]),
            },
        },
        module: {
            noParse: /SaxonJS3(\.rt)?\.js$/,
            rules: [
                {test: /SaxonJS3(\.rt)?\.js$/, use: SAXON_PATCH_LOADER},
            ],
        },
    };
}

// xml-core's dist sets its own public path and loads its worker and wasm from it.
function _browserFromDist(entry, saxon) {
    if (saxon !== undefined) {
        throw new Error(`saxon does not apply to xmlCore: 'dist': xml-core's browser dist bundles the SaxonJS runtime.`);
    }
    return {entry, ...XML_CORE_EXTERNAL};
}

function _common({root, uniqueName}) {
    if (!root || !uniqueName) {
        throw new Error('xml-core webpack config needs {root, uniqueName}.');
    }
    return {
        mode: 'production',
        context: root,
        experiments: {outputModule: true},
        output: {
            module: true,
            chunkFormat: 'module',
            library: {type: 'module'},
            clean: true,
            // Two of these bundles on one page each carry a webpack runtime; distinct names keep
            // their chunk-loading globals apart.
            uniqueName,
        },
        externalsType: 'module',
        optimization: {
            // Terser strips the /*#__PURE__*/ annotations the domain modules depend on, and the
            // consumer then keeps every ruleset. The consuming app minifies anyway.
            minimize: false,
            // Without hoisting, each module keeps its __webpack_require__ wrapper and the consumer's
            // bundler cannot see that the inlined asset blobs are unreachable.
            concatenateModules: true,
            usedExports: true,
            providedExports: true,
            sideEffects: true,
        },
        resolve: {
            extensions: ['.ts', '.js', '.xml', '.xsl', '.mjs'],
            // The consumer's node_modules first: xml-core's third-party imports must resolve to the
            // consumer's copies, even when xml-core has node_modules of its own.
            modules: [path.join(root, 'node_modules'), 'node_modules'],
        },
        module: {
            rules: [
                {
                    test: /\.(xsd|json|xml)$/,
                    include: [path.join(root, 'src'), path.join(XML_CORE_ROOT, 'src')],
                    type: 'javascript/auto',
                    use: INLINE_ASSETS_LOADER,
                },
                _typescriptRule(),
            ],
        },
    };
}

// Type checking is the consumer's `tsc --noEmit`; the loader only strips types, so the same files
// compile whether they are reached through the consumer's tree or xml-core's.
function _typescriptRule() {
    return {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: {loader: 'ts-loader', options: {transpileOnly: true, compilerOptions: {declaration: false}}},
    };
}

// Resolved from the consumer, which owns the build dependencies.
function _merge(root, ...configs) {
    const {merge} = require(require.resolve('webpack-merge', {paths: [root]}));
    return merge(...configs);
}

module.exports = {createNodeConfig, createBrowserConfig};
