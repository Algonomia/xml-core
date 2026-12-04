// Compiles every XSLT stylesheet (.xsl / .xslt) under a source root to a SaxonJS SEF (.sef.json) next
// to it, to be inlined in a bundle and run by SaxonJS. The *.sch.xsl intermediates of the Schematron
// compiler are left out.
import {readFileSync} from 'node:fs';
import {glob} from 'tinyglobby';
import {assertNoSaxonPitfall, exportSef} from './saxon.mjs';

export async function compileStylesheets(sourceRoot) {
    const xslFiles = await glob([`${sourceRoot}/**/*.xsl`, `${sourceRoot}/**/*.xslt`, `!${sourceRoot}/**/*.sch.xsl`]);
    console.log(`Found ${xslFiles.length} stylesheet(s).`);
    for (const xslFile of xslFiles) {
        assertNoSaxonPitfall(xslFile, readFileSync(xslFile, 'utf-8'));
    }
    for (const xslFile of xslFiles) {
        const sefFile = xslFile.replace(/\.xslt?$/, '.sef.json');
        exportSef(xslFile, sefFile);
        console.log(`${xslFile} -> ${sefFile}`);
    }
}
