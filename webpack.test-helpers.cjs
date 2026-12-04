const {createNodeConfig} = require('./build-tools/bundle/webpack.cjs');

// The spec helpers, for repositories that test against xml-core's dist. Node only, with their own full
// SaxonJS: evaluateXPath compiles the XPath it is given at run time.
module.exports = createNodeConfig({
    root: __dirname,
    uniqueName: 'xml-core-test-helpers',
    entry: './testing/index.ts',
    outDir: 'dist/test-helpers',
});
