import { ConvertError, type Adapter, type FileData } from '../../registry/types';
import { shrink, type Quality } from '../../scan/quality';
import { decodeImage } from '../image/decode';
import { makeWorker, recognise, textLayer, type PageResult } from '../ocr/ocr';
import { pdfLib, pdfOut, savePdf } from './lib';
import { embedPlainFonts } from './text-layer';

const MM = 72 / 25.4;
const SIZES: Record<string, [number, number]> = { a4: [210 * MM, 297 * MM], letter: [612, 792] };

/**
 * A scan's pages → one PDF, page after page (never two in memory), with invisible text over the
 * words when `ocr` is on. There is no page limit here: 30 pages is an ordinary scan.
 */
const adapter: Adapter = {
	convert: (input, options, progress) => adapter.combine!([input], options, progress),
	async combine(inputs, options, progress) {
		if (!inputs.length) throw new ConvertError('nothing');
		const { PDFDocument } = await pdfLib();
		const doc = await PDFDocument.create();
		const size = String(options.pageSize ?? 'a4');
		// Receipts keep their own shape, as wide as a till roll (80 mm): "0,1,0" marks them.
		const fits = String(options.fits ?? '').split(',');
		const quality = String(options.quality ?? 'medium') as Quality;
		const ocr = options.ocr === true;
		let done = 0;
		const worker = ocr ? await makeWorker('ara+eng', (r) => progress?.((done + 0.1 + 0.9 * r) / inputs.length)) : null;
		try {
			await worker?.setParameters({ tessedit_pageseg_mode: '6' as never });
			const fonts = ocr ? await embedPlainFonts(doc) : null;
			for (const [i, file] of inputs.entries()) {
				const blob = new Blob([file.bytes as Uint8Array<ArrayBuffer>], { type: file.type });
				const small = await shrink(blob, quality);
				const picture = await doc.embedJpg(new Uint8Array(await small.arrayBuffer()));
				const wide = picture.width > picture.height;
				let w: number;
				let h: number;
				if (fits[i] === '1') {
					w = 80 * MM;
					h = (w * picture.height) / picture.width;
				} else if (SIZES[size]) [w, h] = wide ? [SIZES[size][1], SIZES[size][0]] : SIZES[size];
				else {
					// As it is: as wide as A4 (a long receipt stays long).
					w = wide ? SIZES.a4[1] : SIZES.a4[0];
					h = (w * picture.height) / picture.width;
				}
				const k = Math.min(w / picture.width, h / picture.height);
				const box = { x: (w - picture.width * k) / 2, y: (h - picture.height * k) / 2, width: picture.width * k, height: picture.height * k };
				const page = doc.addPage([w, h]);
				page.drawImage(picture, box);
				if (worker && fonts) {
					const { image } = await decodeImage(file);
					const r: PageResult = await recognise(worker, image);
					await textLayer(page, r, fonts, box);
				}
				progress?.(++done / inputs.length);
			}
		} finally {
			await worker?.terminate();
		}
		if (options.title) doc.setTitle(String(options.title));
		return [pdfOut(String(options.name || 'scan') + '.pdf', await savePdf(doc))];
	}
};

/** The same pages as separate pictures. */
export const asPictures: Adapter = {
	convert: (input, options, progress) => asPictures.combine!([input], options, progress),
	async combine(inputs, options, progress) {
		const png = options.format === 'png';
		const out: FileData[] = [];
		const digits = String(inputs.length).length;
		for (const [i, file] of inputs.entries()) {
			const blob = await shrink(new Blob([file.bytes as Uint8Array<ArrayBuffer>], { type: file.type }), String(options.quality ?? 'high') as Quality, png ? 'image/png' : 'image/jpeg');
			const n = inputs.length > 1 ? `-${String(i + 1).padStart(digits, '0')}` : '';
			out.push({ name: `${options.name || 'scan'}${n}.${png ? 'png' : 'jpg'}`, type: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()) });
			progress?.((i + 1) / inputs.length);
		}
		return out;
	}
};

/** The text of the pages, for copying. One reader for all of them: starting it takes a second. */
export const asText: Adapter = {
	convert: (input, options, progress) => asText.combine!([input], options, progress),
	async combine(inputs, _options, progress) {
		let done = 0;
		const worker = await makeWorker('ara+eng', (r) => progress?.((done + r) / inputs.length));
		const pages: string[] = [];
		try {
			await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
			for (const file of inputs) {
				pages.push((await recognise(worker, (await decodeImage(file)).image)).text);
				done++;
			}
		} finally {
			await worker.terminate();
		}
		const text = pages.filter(Boolean).join('\n\n');
		if (!text) throw new ConvertError('nothing');
		return [{ name: 'scan.txt', type: 'text/plain;charset=utf-8', bytes: new TextEncoder().encode(text) }];
	}
};

export default adapter;
