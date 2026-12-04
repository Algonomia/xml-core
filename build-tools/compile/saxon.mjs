// How the compilers run Saxon: the xslt3-he command, and the constructs they refuse before compiling.
import {execSync} from 'node:child_process';
import {createRequire} from 'node:module';

// Resolved from xml-core's own dependencies, not from the PATH of whoever runs the compilers.
const XSLT3 = `"${process.execPath}" "${createRequire(import.meta.url).resolve('xslt3-he/xslt3.js')}"`;

export function xslt3(args) {
    execSync(`${XSLT3} ${args}`, {stdio: 'inherit'});
}

// Compiles a stylesheet to a SaxonJS SEF.
export function exportSef(xslFile, sefFile) {
    xslt3(`-t -xsl:${xslFile} -export:${sefFile} -nogo -relocate:on -ns:##html5`);
}

// XSLT 1.0 constructs SaxonJS does not evaluate as the XSLT 1.0 specification says. Each one changes
// an output without any error, so the compilers refuse them up front.
const PITFALLS = [
    {
        // SaxonJS 3 rewrites a self-inequality to false at compile time, so the classic NaN test
        // "$x != $x" never fires and NaN flows into the output.
        pattern: /\$([A-Za-z_][\w.-]*)\s*!=\s*\$\1(?![\w.-])/g,
        fix: "test NaN with string($x) = 'NaN'",
    },
];

export function findSaxonPitfalls(source) {
    const lines = source.split('\n');
    return PITFALLS.flatMap(({pattern, fix}) => lines.flatMap((line, index) =>
        [...line.matchAll(pattern)].map((match) => ({line: index + 1, text: match[0], fix}))));
}

// Throws with every occurrence in the file, so a build stops before compiling it.
export function assertNoSaxonPitfall(file, source) {
    const found = findSaxonPitfalls(source);
    if (found.length === 0) return;
    const lines = found.map(({line, text, fix}) => `  ${file}:${line}: "${text}" — ${fix}`);
    throw new Error(`Constructs SaxonJS evaluates differently from XSLT 1.0:\n${lines.join('\n')}`);
}
