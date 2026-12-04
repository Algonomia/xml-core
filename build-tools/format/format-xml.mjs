// Indents an XML file: one element per line, text kept inline with its element, comments, CDATA
// sections and processing instructions kept as written.
import {readFileSync, writeFileSync} from 'node:fs';
import {basename, dirname, extname, join, resolve} from 'node:path';

// Writes the indented file to outputPath, by default <input>.formatted.xml next to the input, and
// returns the path written.
export function formatXmlFile(inputPath, outputPath, {useTabs = false, indentSize = 4} = {}) {
    const absoluteInput = resolve(inputPath);
    const absoluteOutput = outputPath
        ? resolve(outputPath)
        : join(dirname(absoluteInput), `${basename(absoluteInput, extname(absoluteInput))}.formatted${extname(absoluteInput) || '.xml'}`);
    const indentUnit = useTabs ? '\t' : ' '.repeat(indentSize);
    writeFileSync(absoluteOutput, _formatXml(readFileSync(absoluteInput, 'utf-8'), indentUnit), 'utf-8');
    return absoluteOutput;
}

function _formatXml(xml, indentUnit) {
    const tokens = [];
    let i = 0;
    const n = xml.length;

    while (i < n) {
        if (xml[i] === '<') {
            if (xml.startsWith('<!--', i)) {
                const end = xml.indexOf('-->', i);
                if (end === -1) throw new Error('Unterminated comment');
                tokens.push({ type: 'comment', value: xml.slice(i, end + 3) });
                i = end + 3;
            } else if (xml.startsWith('<![CDATA[', i)) {
                const end = xml.indexOf(']]>', i);
                if (end === -1) throw new Error('Unterminated CDATA');
                tokens.push({ type: 'cdata', value: xml.slice(i, end + 3) });
                i = end + 3;
            } else if (xml.startsWith('<?', i)) {
                const end = xml.indexOf('?>', i);
                if (end === -1) throw new Error('Unterminated processing instruction');
                tokens.push({ type: 'pi', value: xml.slice(i, end + 2) });
                i = end + 2;
            } else if (xml.startsWith('<!', i)) {
                let depth = 0;
                let j = i;
                while (j < n) {
                    if (xml[j] === '<') depth++;
                    else if (xml[j] === '>') {
                        depth--;
                        if (depth === 0) { j++; break; }
                    }
                    j++;
                }
                tokens.push({ type: 'doctype', value: xml.slice(i, j) });
                i = j;
            } else {
                let j = i + 1;
                let inQuote = null;
                while (j < n) {
                    const c = xml[j];
                    if (inQuote) {
                        if (c === inQuote) inQuote = null;
                    } else if (c === '"' || c === "'") {
                        inQuote = c;
                    } else if (c === '>') {
                        j++;
                        break;
                    }
                    j++;
                }
                const raw = xml.slice(i, j);
                let type;
                if (raw.startsWith('</')) type = 'close';
                else if (raw.endsWith('/>')) type = 'self';
                else type = 'open';
                tokens.push({ type, value: raw });
                i = j;
            }
        } else {
            let j = i;
            while (j < n && xml[j] !== '<') j++;
            const text = xml.slice(i, j);
            if (text.trim().length > 0) {
                tokens.push({ type: 'text', value: text });
            }
            i = j;
        }
    }

    const out = [];
    let depth = 0;
    let prevType = null;

    const elementChildCounts = [];

    for (let k = 0; k < tokens.length; k++) {
        const tok = tokens[k];

        if (tok.type === 'pi' || tok.type === 'doctype') {
            if (out.length > 0) out.push('\n');
            out.push(tok.value);
            prevType = tok.type;
            continue;
        }

        if (tok.type === 'open') {
            const hasInlineText = tokens[k + 1]?.type === 'text' && tokens[k + 2]?.type === 'close';
            if (hasInlineText) {
                if (out.length > 0) out.push('\n');
                out.push(indentUnit.repeat(depth));
                out.push(tok.value);
                out.push(tokens[k + 1].value.trim());
                out.push(tokens[k + 2].value);
                k += 2;
                prevType = 'close';
                continue;
            }
            if (out.length > 0) out.push('\n');
            out.push(indentUnit.repeat(depth));
            out.push(tok.value);
            depth++;
            prevType = 'open';
            continue;
        }

        if (tok.type === 'close') {
            depth = Math.max(0, depth - 1);
            if (prevType !== 'open') {
                out.push('\n');
                out.push(indentUnit.repeat(depth));
            }
            out.push(tok.value);
            prevType = 'close';
            continue;
        }

        if (tok.type === 'self') {
            if (out.length > 0) out.push('\n');
            out.push(indentUnit.repeat(depth));
            out.push(tok.value);
            prevType = 'self';
            continue;
        }

        if (tok.type === 'comment' || tok.type === 'cdata') {
            if (out.length > 0) out.push('\n');
            out.push(indentUnit.repeat(depth));
            out.push(tok.value);
            prevType = tok.type;
            continue;
        }

        if (tok.type === 'text') {
            out.push(tok.value.trim());
            prevType = 'text';
            continue;
        }
    }

    return out.join('') + '\n';
}
