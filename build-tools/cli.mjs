#!/usr/bin/env node
// usage: xml-core <command> [arguments], from the root of a repository whose XML assets run on
// xml-core's engines.
import {compileSchematrons} from './compile/schematrons.mjs';
import {compileStylesheets} from './compile/stylesheets.mjs';
import {formatXmlFile} from './format/format-xml.mjs';

const COMMANDS = {
    'compile-schematrons': {
        usage: 'compile-schematrons [source-root]                     compiles every Schematron rule set to SEF, each with its rules catalog (source-root: src)',
        run: ([sourceRoot = 'src']) => compileSchematrons(sourceRoot),
    },
    'compile-stylesheets': {
        usage: 'compile-stylesheets [source-root]                     compiles every XSLT stylesheet to SEF (source-root: src)',
        run: ([sourceRoot = 'src']) => compileStylesheets(sourceRoot),
    },
    format: {
        usage: 'format <input.xml> [output.xml] [--tabs] [--indent N]  indents an XML file (output: <input>.formatted.xml)',
        run: (args) => {
            const indentAt = args.indexOf('--indent');
            const [input, output] = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--indent');
            if (!input) throw new Error(`usage: xml-core ${COMMANDS.format.usage}`);
            const written = formatXmlFile(input, output, {
                useTabs: args.includes('--tabs'),
                indentSize: indentAt === -1 ? 4 : Number.parseInt(args[indentAt + 1], 10),
            });
            console.log(`Formatted XML written to: ${written}`);
        },
    },
};

const [command, ...args] = process.argv.slice(2);
if (!Object.hasOwn(COMMANDS, command ?? '')) {
    console.error(`usage: xml-core <command>\n${Object.values(COMMANDS).map((c) => `  ${c.usage}`).join('\n')}`);
    process.exit(2);
}
try {
    await COMMANDS[command].run(args);
} catch (error) {
    // xslt3-he has already printed its own output when it fails.
    if (error.status === undefined) console.error(error.message);
    process.exit(error.status ?? 1);
}
