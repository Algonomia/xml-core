import {describe, expect, it} from 'vitest';
import {Pipeline, type PipelineStep} from './pipeline';

const _upper: PipelineStep = {run: (input) => String(input).toUpperCase()};
const _length: PipelineStep = {run: async (input) => String(input).length};
const _never: PipelineStep = {run: () => new Promise(() => undefined)};

describe('Pipeline.run', () => {
    it('should_store_each_step_output_under_its_key_in_order', async () => {
        const pipeline = new Pipeline('src', [
            {step: _upper, inputKey: 'src', outputKey: 'upper'},
            {step: _length, inputKey: 'upper', outputKey: 'length'},
        ]);
        const bag = await pipeline.run('<a/>');
        expect(Object.keys(bag)).toEqual(['src', 'upper', 'length']);
        expect(bag).toEqual({src: '<a/>', upper: '<A/>', length: 4});
    });

    it('should_accept_a_pipeline_as_a_step', async () => {
        const inner = new Pipeline('in', [{step: _upper, inputKey: 'in', outputKey: 'upper'}]);
        const outer = new Pipeline('src', [{step: inner, inputKey: 'src', outputKey: 'inner'}]);
        expect(await outer.run('<a/>')).toEqual({src: '<a/>', inner: {in: '<a/>', upper: '<A/>'}});
    });

    it('should_drop_the_omitted_keys_from_the_result', async () => {
        const pipeline = new Pipeline('src', [{step: _upper, inputKey: 'src', outputKey: 'upper'}], ['src']);
        expect(await pipeline.run('<a/>')).toEqual({upper: '<A/>'});
    });

    it('should_reject_a_step_reading_a_key_no_earlier_step_produced', async () => {
        const pipeline = new Pipeline('src', [{step: _upper, inputKey: 'missing', outputKey: 'upper'}]);
        await expect(pipeline.run('<a/>')).rejects.toThrow(/needs input "missing".*Available: \[src\]/);
    });

    it('should_reject_when_the_timeout_elapses', async () => {
        const pipeline = new Pipeline('src', [{step: _never, inputKey: 'src', outputKey: 'never'}]);
        await expect(pipeline.run('<a/>', {timeoutMs: 10})).rejects.toThrow(/timed out after 10 ms/);
    });

    it('should_reject_doctype_and_entity_declarations', async () => {
        const pipeline = new Pipeline('src', [{step: _upper, inputKey: 'src', outputKey: 'upper'}]);
        await expect(pipeline.run('<!DOCTYPE foo><a/>')).rejects.toThrow(/not allowed/);
        await expect(pipeline.run('<!ENTITY x "y"><a/>')).rejects.toThrow(/not allowed/);
    });

});

describe('Pipeline.run, size limit', () => {
    const _ONE_KB = 1 / 1024;
    const pipeline = new Pipeline('src', [{step: _upper, inputKey: 'src', outputKey: 'upper'}]);

    it('should_accept_input_whose_utf8_size_is_exactly_the_limit', async () => {
        expect(await pipeline.run('x'.repeat(1024), {maxMBInputSize: _ONE_KB})).toHaveProperty('upper');
    });

    it('should_reject_input_whose_utf8_size_exceeds_the_limit_in_megabytes', async () => {
        await expect(pipeline.run('x'.repeat(1025), {maxMBInputSize: _ONE_KB}))
            .rejects.toThrow('Input XML exceeds maximum allowed size (0.0009765625 MB).');
    });

    it('should_count_each_character_at_its_utf8_size', async () => {
        const twoBytes = 'é'.repeat(512);
        const threeBytes = '€'.repeat(341) + 'x';
        const fourBytes = '😀'.repeat(256);
        for (const exactlyOneKb of [twoBytes, threeBytes, fourBytes]) {
            expect(await pipeline.run(exactlyOneKb, {maxMBInputSize: _ONE_KB})).toHaveProperty('upper');
            await expect(pipeline.run(exactlyOneKb + 'x', {maxMBInputSize: _ONE_KB})).rejects.toThrow(/exceeds maximum allowed size/);
        }
    });

    it('should_count_a_lone_surrogate_as_the_three_bytes_of_its_replacement_character', async () => {
        const loneSurrogates = '\uD800'.repeat(341) + 'x';
        expect(await pipeline.run(loneSurrogates, {maxMBInputSize: _ONE_KB})).toHaveProperty('upper');
        await expect(pipeline.run(loneSurrogates + 'x', {maxMBInputSize: _ONE_KB})).rejects.toThrow(/exceeds maximum allowed size/);
    });

    it('should_default_the_limit_to_50_megabytes', async () => {
        const fiftyMb = 'x'.repeat(50 * 1024 * 1024);
        expect(await pipeline.run(fiftyMb)).toHaveProperty('upper');
        await expect(pipeline.run(fiftyMb + 'x')).rejects.toThrow('Input XML exceeds maximum allowed size (50 MB).');
    });

    it('should_reject_a_limit_that_is_not_a_positive_number_of_megabytes', async () => {
        for (const maxMBInputSize of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
            await expect(pipeline.run('<a/>', {maxMBInputSize})).rejects.toThrow(/maxMBInputSize must be a positive number of megabytes/);
        }
    });
});
