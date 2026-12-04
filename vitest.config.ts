import {defineConfig} from 'vitest/config';
import {xmlCoreVitest} from './build-tools/bundle/vitest.mjs';

export default defineConfig(xmlCoreVitest({root: import.meta.dirname, xmlCoreRoot: import.meta.dirname}));
