
const axeConsoleLogs = (results) => {
    // This is a function that will be used to check for axe console logs
    // This function will be called in the afterEach hook of the test
    const { violations , passes ,incomplete, inapplicable } = results;
    console.log( `Violations: ${violations.length} ` );
    console.log( `Passes: ${passes.length} ` );
    console.log( `Incomplete: ${incomplete.length} ` );
    console.log( `Inapplicable: ${inapplicable.length} ` );
};

const axeViolations = (violations) => {
    // This is a function that will be used to check for axe violations
    // This function will be called in the afterEach hook of the test
    if (violations.length > 0) {
        violations.forEach((violation) => {
            const node = violation.nodes[0];
            console.groupCollapsed( `Axe Violation: ${violation.description} ` );
            console.log( `${violation.impact} : ${node.failureSummary} ` );
            console.log( `HTML: ${node.html} ` );
            console.log( `Help URL: ${violation.helpUrl} ` );
            console.groupEnd()
        });
    }
};

export { axeConsoleLogs, axeViolations };