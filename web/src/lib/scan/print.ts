import { platform, printDocument } from '../platform';

const SHEET = '@page{margin:0}body{margin:0}img{display:block;width:100vw;height:100vh;object-fit:contain;break-after:page}img:last-child{break-after:auto}';

/** Prints finished pages, one per sheet, through a hidden frame (the PDF itself cannot be printed from a page). */
export async function printPages(pages: Blob[], title: string) {
	if (platform() === 'android') {
		// The app prints from a document of its own, which cannot see this page's pictures: they go inside it.
		const inline = (b: Blob) =>
			new Promise<string>((ok, no) => {
				const r = new FileReader();
				r.onload = () => ok(r.result as string);
				r.onerror = () => no(r.error);
				r.readAsDataURL(b);
			});
		const srcs = await Promise.all(pages.map(inline));
		await printDocument(`<!doctype html><title>${title.replace(/[<&]/g, '')}</title><style>${SHEET}</style>${srcs.map((u) => `<img src="${u}" alt="">`).join('')}`, title, '[].every.call(document.images,function(i){return i.complete})');
		return;
	}
	const urls = pages.map((p) => URL.createObjectURL(p));
	const frame = document.createElement('iframe');
	frame.title = title;
	frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0';
	frame.srcdoc = `<!doctype html><style>${SHEET}</style>${urls.map((u) => `<img src="${u}" alt="">`).join('')}`;
	const loaded = new Promise((r) => (frame.onload = r));
	document.body.append(frame);
	await loaded;
	frame.contentWindow!.print();
	// The dialog blocks on computers; the minute is for the ones where it does not.
	setTimeout(() => {
		frame.remove();
		for (const u of urls) URL.revokeObjectURL(u);
	}, 60_000);
}
