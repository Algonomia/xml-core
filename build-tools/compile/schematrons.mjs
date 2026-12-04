// Compiles every Schematron rule set (.sch) under a source root to a SaxonJS SEF (.sef.json) next to
// it, through SchXslt2's XSLT intermediate (.sch.xsl), and writes its rules catalog (.rules.json):
// the implementable rules, each with its id, error type, rule and description.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {glob} from 'tinyglobby';
import {assertNoSaxonPitfall, exportSef, xslt3} from './saxon.mjs';

const SCH_TO_XSL = fileURLToPath(new URL('../vendor/schxslt2-1.9/src/main/resources/content/transpile.xsl', import.meta.url));

export async function compileSchematrons(sourceRoot) {
    const schFiles = await glob(`${sourceRoot}/**/*.sch`);
    console.log(`Found ${schFiles.length} Schematron rule set(s).`);
    if (schFiles.length === 0) return;
    for (const schFile of schFiles) {
        assertNoSaxonPitfall(schFile, readFileSync(schFile, 'utf-8'));
    }

    // Cached under the working directory, so a build never writes into xml-core.
    const schToXslSef = resolve('node_modules/.cache/xml-core/transpile.sef.json');
    mkdirSync(dirname(schToXslSef), {recursive: true});
    exportSef(SCH_TO_XSL, schToXslSef);

    for (const schFile of schFiles) {
        const xslFile = schFile.replace(/\.sch$/, '.sch.xsl');
        const sefFile = schFile.replace(/\.sch$/, '.sef.json');
        xslt3(`-s:${schFile} -xsl:${schToXslSef} -o:${xslFile}`);
        exportSef(xslFile, sefFile);
        console.log(`${schFile} -> ${sefFile}`);

        const all = _extractCatalog(readFileSync(schFile, 'utf-8'));
        const catalog = all.filter((r) => !r.nonImplementable).map(({nonImplementable: _, ...rest}) => rest);
        const catalogFile = schFile.replace(/\.sch$/, '.rules.json');
        writeFileSync(catalogFile, JSON.stringify(catalog, null, 4) + '\n', 'utf-8');
        console.log(`${schFile} -> ${catalogFile} (${catalog.length} implementable rules, ${all.length - catalog.length} non-implementable skipped)`);
    }
}

function _extractCatalog(content) {
    const rules = [];
    const patternRe = /<pattern\s+([^>]*?)>([\s\S]*?)<\/pattern>/g;
    let match;
    while ((match = patternRe.exec(content)) !== null) {
        const [, attrs, body] = match;
        const patternId = _attr(attrs, 'id');
        const errorType = _attr(attrs, 'errorType');
        const ruleId = _attr(attrs, 'ruleId');
        if (!errorType || !ruleId) {
            console.warn(`  pattern ${patternId || '(unnamed)'} missing errorType/ruleId — skipped`);
            continue;
        }
        rules.push({
            patternId,
            errorType,
            ruleId,
            rule: _classedParagraph(body, 'rule'),
            description: _classedParagraph(body, 'description'),
            nonImplementable: _attr(attrs, 'nonImplementable') === 'true',
        });
    }
    return rules;
}

function _attr(attrs, name) {
    const match = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
    return match ? match[1] : '';
}

function _classedParagraph(body, className) {
    const re = new RegExp(`<p\\b[^>]*\\bclass="${className}"[^>]*>([\\s\\S]*?)</p>`);
    const match = body.match(re);
    if (match) {
        return _unescapeXml(match[1].replace(/\s+/g, ' ').trim()) ?? '';
    }
    return '';
}

function _unescapeXml(s) {
    return s
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');
}
