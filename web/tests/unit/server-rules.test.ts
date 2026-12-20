import { describe, expect, it } from 'vitest';
import ar from '../../src/lib/i18n/ar.json';
import en from '../../src/lib/i18n/en.json';
import { minutes, t } from '../../src/lib/i18n/index';

describe('server rules wording (Stage 3 A4)', () => {
	it('says the minutes with Arabic number agreement', () => {
		expect(minutes('ar', 1)).toBe('دقيقة واحدة');
		expect(minutes('ar', 2)).toBe('دقيقتين');
		expect(minutes('ar', 10)).toBe('10 دقائق');
		expect(minutes('ar', 15)).toBe('15 دقيقة');
		expect(minutes('en', 1)).toBe('1 minute');
		expect(minutes('en', 10)).toBe('10 minutes');
	});

	it('device tools say "runs on your device", server tools "deleted automatically"', () => {
		expect(t('en', 'tool.privacy')).toBe('On your device, offline');
		expect(t('ar', 'tool.privacy')).toBe('على جهازك، دون إنترنت');
		expect(t('ar', 'tool.serverDelete', { min: minutes('ar', 10) })).toContain('يُحذف الملف تلقائيًا خلال 10 دقائق');
		expect(t('en', 'tool.serverDelete', { min: minutes('en', 10) })).toContain('deleted automatically within 10 minutes');
	});

	it('no longer promises that nothing is ever uploaded', () => {
		for (const text of [JSON.stringify(ar), JSON.stringify(en)]) {
			expect(text).not.toMatch(/ترفعها لأي مكان|ترفع ملفاتك لأي مكان|nothing gets uploaded|without uploading your files anywhere/);
		}
	});

	it('limit messages carry the limit', () => {
		expect(t('en', 'err.daily-limit', { jobs: 100 })).toContain('100');
		expect(t('ar', 'err.too-many-files', { files: 40 })).toContain('40');
	});
});
