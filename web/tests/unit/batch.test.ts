import { describe, expect, it } from 'vitest';
import { tools } from '../../src/lib/registry/tools';

/**
 * Roadmap Stage 2.5: tools that turn one file into one file take many files in one run, and
 * the results come as one ZIP ("Download all (ZIP)" in ResultList, e2e in images/pdf/smoke).
 * The only tools that take one file at a time are listed here, each for a reason.
 */
const ONE_AT_A_TIME: Record<string, string> = {
	'organize-pdf': 'interactive editor on one document',
	'sign-pdf': 'interactive editor on one document',
	'edit-pdf': 'interactive editor on one document',
	'fill-pdf-form': 'interactive editor on one document',
	'redact-pdf': 'interactive editor on one document',
	'favicon-generator': 'one image becomes a whole icon set'
};

describe('batch (roadmap Stage 2.5)', () => {
	it('every file tool takes many files, except the listed ones', () => {
		const single = tools.filter((t) => !t.widget && !t.combine && !t.batch).map((t) => t.id);
		expect(single.sort()).toEqual(Object.keys(ONE_AT_A_TIME).sort());
	});
});
