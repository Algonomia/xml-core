// SaxonJS (SaxonJS3.js for the browser, SaxonJS3N.js for Node) is Closure-compiled and relies on
// sloppy-mode implicit globals. Prepending var declarations makes those bindings local to the module
// that wraps it, which matters twice:
//   - under strict-mode consumers (Angular CLI / Karma) the bare assignments would throw;
//   - two copies loaded side by side (two pipeline packages, each bundling its own) would otherwise
//     share them, and the copy loaded first then silently loses its schematron assertions.
// No Saxonica code is touched: the declarations only hoist bindings SaxonJS already creates
// implicitly, so its behaviour is unchanged. The vendored file stays byte-identical to the download.
module.exports = function (source) {
    return 'var Resources,abstractNode,HostPlatform,ScheduleImpl;' + source;
};
