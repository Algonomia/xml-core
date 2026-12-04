const {createNodeConfig} = require('./build-tools/bundle/webpack.cjs');

module.exports = createNodeConfig({root: __dirname, uniqueName: 'xml-core'});
