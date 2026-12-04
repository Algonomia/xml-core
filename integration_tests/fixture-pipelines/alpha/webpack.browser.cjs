const {createBrowserConfig} = require('@algonomia/xml-core/webpack');

module.exports = createBrowserConfig({root: __dirname, uniqueName: 'fixture-alpha', xmlCore: 'dist'});
