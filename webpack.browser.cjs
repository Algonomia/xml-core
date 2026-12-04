const {createBrowserConfig} = require('./build-tools/bundle/webpack.cjs');

// The SaxonJS runtime, without the XPath compiler: everything xml-core runs in the browser is compiled
// at build time.
module.exports = createBrowserConfig({root: __dirname, uniqueName: 'xml-core', saxon: 'runtime'});
