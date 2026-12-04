const {createNodeConfig} = require('@algonomia/xml-core/webpack');

module.exports = createNodeConfig({root: __dirname, uniqueName: 'fixture-alpha', xmlCore: 'dist'});
