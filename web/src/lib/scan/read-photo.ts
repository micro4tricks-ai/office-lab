import { decodeImage } from '../adapters/image/decode';
import { exifOrientation } from '../adapters/image/metadata';

/** Width and height of a JPEG as it is meant to be seen (after its EXIF rotation), read from its header alone. */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
	if (b[0] !== 0xff || b[1] !== 0xd8) return null;
	let turned = false;
	for (let i = 2; i + 9 < b.length && b[i] === 0xff; ) {
		const m = b[i + 1];
		const len = (b[i + 2] << 8) | b[i + 3];
		if (m === 0xe1 && exifOrientation(b.subarray(i + 4, i + 2 + len)) >= 5) turned = true;
		// The frame header; C4, C8 and CC are other tables in the same range.
		if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
			const height = (b[i + 5] << 8) | b[i + 6];
			const width = (b[i + 7] << 8) | b[i + 8];
			return turned ? { width: height, height: width } : { width, height };
		}
		i += 2 + len;
	}
	return null;
}

/**
 * A photo's pixels, at most `max` on the long side. Phones take up to 108 megapixels: a JPEG is
 * made smaller while it is unpacked, so that its full size is never held in the page's memory.
 */
export async function readPhoto(photo: Blob, name: string, max: number): Promise<ImageData> {
	const bytes = new Uint8Array(await photo.arrayBuffer());
	const size = jpegSize(bytes);
	let bmp: ImageBitmap;
	if (size) {
		const k = max / Math.max(size.width, size.height);
		bmp = await createImageBitmap(
			new Blob([bytes], { type: 'image/jpeg' }),
			k < 1 ? { resizeWidth: Math.round(size.width * k), resizeHeight: Math.round(size.height * k), resizeQuality: 'medium' } : {}
		);
	} else {
		const { image } = await decodeImage({ name, type: photo.type, bytes });
		if (Math.max(image.width, image.height) <= max) return image;
		bmp = await createImageBitmap(image);
	}
	const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const ctx = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k)).getContext('2d')!;
	ctx.drawImage(bmp, 0, 0, ctx.canvas.width, ctx.canvas.height);
	bmp.close();
	return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}
