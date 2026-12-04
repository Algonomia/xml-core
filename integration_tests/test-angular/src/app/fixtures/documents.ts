// The same two documents for both fixtures, which differ only by name and namespace.
export const validDocument = (name: 'alpha' | 'beta') =>
    `<${name} xmlns="urn:fixture:${name}"><country>FR</country><amount>10.5</amount><amount>20</amount></${name}>`;

export const invalidDocument = (name: 'alpha' | 'beta') =>
    `<${name} xmlns="urn:fixture:${name}" link="https://x.example"><country>US</country><amount>600</amount><amount>500</amount><extra/></${name}>`;

export const expectedInvalidReport = (name: 'alpha' | 'beta') => {
    const upper = name.toUpperCase();
    return {
        sanity: {violations: []},
        xsd: [{
            message: `Schemas validity error : Element '{urn:fixture:${name}}extra': This element is not expected. Expected is ( {urn:fixture:${name}}amount ).`,
            line: 1,
            file: 'document.xml',
        }],
        rules: [
            {test: 'f:total(a:amount) le 1000', patternId: `rule-${upper}2`, xPath: `/Q{urn:fixture:${name}}${name}[1]`, message: `[${upper}2] Total 1100 exceeds 1000.`},
            {test: "matches(., '^(FR|DE|LU)$')", patternId: `rule-${upper}1`, xPath: `/Q{urn:fixture:${name}}${name}[1]/Q{urn:fixture:${name}}country[1]`, message: `[${upper}1] Country US is not supported.`},
        ],
        summary: `<?xml version="1.0" encoding="UTF-8"?><summary fixture="${name}" country="US" count="2" total="1100.00"/>`,
    };
};
