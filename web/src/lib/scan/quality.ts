/** The three sizes a scan can be exported in: the long side in pixels, and how strongly JPEG packs it. */
export const QUALITY = {
	small: { max: 1500, quality: 0.55 },
	medium: { max: 2200, quality: 0.72 },
	high: { max: 3508, quality: 0.88 }
} as const;
export type Quality = keyof typeof QUALITY;

/** A page as a JPEG of the chosen quality (runs in a worker). */
export async function shrink(page: Blob, q: Quality, type: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<Blob> {
	const { max, quality } = QUALITY[q];
	const bmp = await createImageBitmap(page);
	const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
	const ctx = c.getContext('2d')!;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(bmp, 0, 0, c.width, c.height);
	bmp.close();
	return c.convertToBlob({ type, quality });
}
