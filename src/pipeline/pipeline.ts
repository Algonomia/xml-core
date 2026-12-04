export type Bag = Record<string, unknown>;

export interface PipelineStep {
    run(input: unknown): unknown | Promise<unknown>;
}

export interface PipelineEntry {
    step: PipelineStep;
    inputKey: string;
    outputKey: string;
}

export interface RunOptions {
    maxMBInputSize?: number;
    timeoutMs?: number;
}

// What a declaration pipeline returns when it starts from the source XML: the declaration it
// generated, the checks run on that declaration, and the audit projection of it.
export type TDeclarationReport<TChecks> = {
    'declaration-xml': string;
    'checks': TChecks;
    'audit-xml': string;
};

const _DEFAULT_MAX_MB_INPUT_SIZE = 50;
const _BYTES_PER_MB = 1024 * 1024;

export class Pipeline implements PipelineStep {
    constructor(
        private readonly entryKey: string,
        private readonly entries: ReadonlyArray<PipelineEntry>,
        private readonly ommitkeys: ReadonlyArray<string> = [],
    ) {}

    async run(rawInput: string, options?: RunOptions): Promise<Bag> {
        this._assertSafeInput(rawInput, options?.maxMBInputSize ?? _DEFAULT_MAX_MB_INPUT_SIZE);
        const timeoutMs = options?.timeoutMs;
        if (timeoutMs === undefined) {
            return this._fold(rawInput);
        }
        return Promise.race([
            this._fold(rawInput),
            new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error(`Pipeline "${this.entryKey}" timed out after ${timeoutMs} ms.`)), timeoutMs)
            ),
        ]);
    }

    private async _fold(rawInput: string): Promise<Bag> {
        const bag: Bag = {[this.entryKey]: rawInput};
        for (const {step, inputKey, outputKey} of this.entries) {
            if (!(inputKey in bag)) {
                throw new Error(
                    `Step writing "${outputKey}" needs input "${inputKey}", which no earlier step produced. ` +
                    `Available: [${Object.keys(bag).join(', ')}].`
                );
            }
            bag[outputKey] = await step.run(bag[inputKey]);
        }
        for (const ommitkey of this.ommitkeys) {
            delete bag[ommitkey];
        }
        return bag;
    }

    private _assertSafeInput(xmlContent: string, maxMBInputSize: number): void {
        this._assertWithinSize(xmlContent, maxMBInputSize);
        this._assertNoDangerousDeclarations(xmlContent);
    }

    private _assertWithinSize(xmlContent: string, maxMBInputSize: number): void {
        if (!(maxMBInputSize > 0) || !Number.isFinite(maxMBInputSize)) {
            throw new Error(`maxMBInputSize must be a positive number of megabytes, got ${maxMBInputSize}.`);
        }
        if (_exceedsUtf8Size(xmlContent, maxMBInputSize * _BYTES_PER_MB)) {
            throw new Error(`Input XML exceeds maximum allowed size (${maxMBInputSize} MB).`);
        }
    }

    private _assertNoDangerousDeclarations(xmlContent: string): void {
        if (/<!DOCTYPE|<!ENTITY|<!ATTLIST\s[^>]*(SYSTEM|PUBLIC)/i.test(xmlContent)) {
            throw new Error('DOCTYPE, ENTITY, and external ATTLIST declarations are not allowed in input XML.');
        }
    }
}

// Whether the UTF-8 encoding of a string is larger than maxBytes, counted without encoding it. A UTF-16
// code unit takes 1 to 3 bytes and a surrogate pair 4 for its two units, so the length alone settles
// most inputs and only the ambiguous ones are walked, stopping as soon as the limit is passed.
function _exceedsUtf8Size(text: string, maxBytes: number): boolean {
    if (text.length > maxBytes) {
        return true;
    }
    if (text.length * 3 <= maxBytes) {
        return false;
    }
    let bytes = 0;
    for (let i = 0; i < text.length && bytes <= maxBytes; i++) {
        const unit = text.charCodeAt(i);
        if (unit < 0x80) {
            bytes += 1;
        } else if (unit < 0x800) {
            bytes += 2;
        } else if (_isSurrogatePairAt(text, i)) {
            bytes += 4;
            i++;
        } else {
            bytes += 3;
        }
    }
    return bytes > maxBytes;
}

function _isSurrogatePairAt(text: string, i: number): boolean {
    return (text.charCodeAt(i) & 0xFC00) === 0xD800 && (text.charCodeAt(i + 1) & 0xFC00) === 0xDC00;
}
