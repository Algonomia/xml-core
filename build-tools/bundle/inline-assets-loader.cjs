const zlib = require('zlib');

module.exports = function(source) {
    this.cacheable && this.cacheable();
    const compressed = zlib.gzipSync(source);
    const base64 = compressed.toString('base64');
    return `export default ${JSON.stringify(base64)};`;
};
