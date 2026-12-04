// Vitest settings for xml-core and the repositories that use its engines: the asset inlining the
// runtime decompressors expect, and how "@algonomia/xml-core" is reached.
//
// usage (vitest.config.ts):
//   import {xmlCoreVitest} from '@algonomia/xml-core/vitest';
//   export default defineConfig(xmlCoreVitest({root: import.meta.dirname, xmlCore: 'dist'}));
//
// xmlCore picks what "@algonomia/xml-core" and "@algonomia/xml-core/testing" are:
//   'source' (default) xml-core's TypeScript sources;
//   'dist' xml-core's own node and test-helpers dists, resolved like any import.
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inlineCompressedAssets} from './vitest-inline-assets.mjs';

const XML_CORE_ROOT = fileURLToPath(new URL('../..', import.meta.url));

const XML_CORE_ALIASES = {
    source: () => ({
        '@algonomia/xml-core/testing': resolve(XML_CORE_ROOT, 'testing/index.ts'),
        '@algonomia/xml-core': resolve(XML_CORE_ROOT, 'src/index.ts'),
        'saxonjs': resolve(XML_CORE_ROOT, 'saxonjs-dual/saxonjs.node.ts'),
    }),
    // Resolved like any import: checked here only to fail early, with the command that builds them.
    dist: () => {
        for (const file of ['dist/node/index.js', 'dist/test-helpers/index.js']) {
            if (!existsSync(resolve(XML_CORE_ROOT, file))) {
                throw new Error(`No xml-core dist at ${resolve(XML_CORE_ROOT, file)}: run "npm run build:all" in ${XML_CORE_ROOT}.`);
            }
        }
        return {};
    },
};

export function xmlCoreVitest({root, xmlCore = 'source'}) {
    if (!Object.hasOwn(XML_CORE_ALIASES, xmlCore)) {
        throw new Error(`xmlCore must be one of ${Object.keys(XML_CORE_ALIASES).join(', ')}, got "${xmlCore}".`);
    }
    return {
        plugins: [inlineCompressedAssets()],
        resolve: {
            // Keeps xml-core's files under the consumer's tree, so their third-party imports resolve
            // to the consumer's node_modules even when xml-core is reached through a symbolic link.
            preserveSymlinks: true,
            alias: XML_CORE_ALIASES[xmlCore](),
        },
        test: {
            environment: 'node',
            include: ['src/**/*.spec.ts', 'testing/**/*.spec.ts', 'build-tools/**/*.spec.ts'],
            exclude: ['**/node_modules/**', 'integration_tests/**'],
            testTimeout: 30000,
            // Test workers don't inherit the parent's node flags, so the larger stack SaxonJS needs
            // on deep documents has to be passed to them here.
            execArgv: ['--stack-size=8192'],
        },
    };
}

