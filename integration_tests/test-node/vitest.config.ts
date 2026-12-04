import {defineConfig} from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['test/**/*.spec.ts'],
        testTimeout: 30000,
        execArgv: ['--stack-size=8192'],
    },
});
