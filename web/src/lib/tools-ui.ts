import data from './tools-ui.json';
import type { Lang } from './registry/types';

/**
 * How the apps show the tools (DESIGN.md §8): the 16 groups on Home, short names that fit under an
 * icon, each tool's colour, and which tools lead. A unit test keeps it in step with the registry.
 */
type Names = Record<Lang, string>;
export type ToolUi = { id: string; hue: string; desktopOnly: boolean } & Names;
export type Group = { id: string; category: string; tools: ToolUi[] } & Names;

export const GROUPS = data.groups as Group[];
export const TABS = data.categories as ({ id: string } & Names)[];
/** The "most used" row: full short names ("دمج PDF"), best first. */
export const MOST_USED = data.mostUsed as ({ id: string } & Names)[];

const byId = new Map(GROUPS.flatMap((g) => g.tools.map((t) => [t.id, t] as const)));
const groupOf = new Map(GROUPS.flatMap((g) => g.tools.map((t) => [t.id, g.id] as const)));
export const toolUi = (id: string) => byId.get(id)!;
export const short = (id: string, lang: Lang) => byId.get(id)?.[lang] ?? id;
export const hue = (id: string) => `hue-${byId.get(id)?.hue ?? 'slate'}`;

const CONVERT = new Set(['pdf-to', 'pdf-from', 'img-conv', 'xl-conv', 'data-fmt', 'docs', 'ebook']);
const VERBS: Record<string, Names> = {
	'merge-pdf': { ar: 'دمج الملفات', en: 'Merge files' },
	'merge-excel': { ar: 'دمج الملفات', en: 'Merge files' },
	'split-pdf': { ar: 'تقسيم الملف', en: 'Split file' },
	'split-excel': { ar: 'تقسيم الملف', en: 'Split file' },
	'compress-pdf': { ar: 'ضغط الملف', en: 'Compress file' },
	'compress-pdf-strong': { ar: 'ضغط الملف', en: 'Compress file' },
	'compress-image': { ar: 'ضغط الصور', en: 'Compress images' },
	'compress-video': { ar: 'ضغط الفيديو', en: 'Compress video' },
	'sign-pdf': { ar: 'حفظ الملف الموقّع', en: 'Make the signed file' },
	'protect-pdf': { ar: 'حماية الملف', en: 'Protect file' },
	'unlock-pdf': { ar: 'فتح الملف', en: 'Unlock file' },
	'compare-pdf': { ar: 'مقارنة الملفين', en: 'Compare files' },
	'remove-background': { ar: 'إزالة الخلفية', en: 'Remove background' },
	'create-zip': { ar: 'ضغط الملفات', en: 'Make the ZIP' },
	'extract-zip': { ar: 'فك الضغط', en: 'Extract' },
	'batch-rename': { ar: 'إعادة التسمية', en: 'Rename' },
	'read-qr': { ar: 'قراءة الرمز', en: 'Read the code' },
	'video-to-mp4': { ar: 'تحويل', en: 'Convert' },
	'video-to-webm': { ar: 'تحويل', en: 'Convert' },
	'video-to-gif': { ar: 'تحويل', en: 'Convert' },
	'convert-audio': { ar: 'تحويل', en: 'Convert' },
	'media-convert': { ar: 'تحويل', en: 'Convert' },
	'ocr-image': { ar: 'استخراج النص', en: 'Extract text' },
	'ocr-pdf': { ar: 'استخراج النص', en: 'Extract text' },
	'ocr-pdf-server': { ar: 'استخراج النص', en: 'Extract text' },
	'organize-pdf': { ar: 'حفظ الترتيب الجديد', en: 'Save the new order' },
	'rotate-pdf': { ar: 'تدوير الصفحات', en: 'Rotate pages' },
	'extract-pdf-pages': { ar: 'استخراج الصفحات', en: 'Extract pages' },
	'delete-pdf-pages': { ar: 'حذف الصفحات', en: 'Delete pages' },
	'crop-pdf': { ar: 'قص الهوامش', en: 'Crop margins' },
	'pdf-add-blank-pages': { ar: 'إضافة الصفحات', en: 'Add pages' },
	'pdf-split-halves': { ar: 'قص الصفحات', en: 'Cut pages' },
	'pdf-n-up': { ar: 'تجميع الصفحات', en: 'Arrange pages' },
	'pdf-booklet': { ar: 'تجهيز الكتيّب', en: 'Make the booklet' },
	'pdf-page-size': { ar: 'تغيير المقاس', en: 'Change size' },
	'edit-pdf': { ar: 'حفظ الملف', en: 'Save file' },
	'fill-pdf-form': { ar: 'حفظ النموذج', en: 'Save form' },
	'pdf-page-numbers': { ar: 'ترقيم الصفحات', en: 'Number pages' },
	'watermark-pdf': { ar: 'إضافة العلامة', en: 'Add watermark' },
	'watermark-image': { ar: 'إضافة العلامة', en: 'Add watermark' },
	'pdf-header-footer': { ar: 'إضافة الرأس والتذييل', en: 'Add header and footer' },
	'pdf-letterhead': { ar: 'وضع ورق الشركة', en: 'Apply letterhead' },
	'redact-pdf': { ar: 'إخفاء المعلومات', en: 'Hide information' },
	'pdf-metadata': { ar: 'حفظ البيانات', en: 'Save details' },
	'pdf-grayscale': { ar: 'تحويل إلى أبيض وأسود', en: 'Make black and white' },
	'flatten-pdf': { ar: 'تثبيت المحتوى', en: 'Flatten' },
	'repair-pdf': { ar: 'إصلاح الملف', en: 'Repair file' },
	'resize-image': { ar: 'تغيير الحجم', en: 'Resize' },
	'crop-rotate-image': { ar: 'حفظ الصورة', en: 'Save image' },
	'upscale-image': { ar: 'تكبير الصورة', en: 'Upscale' },
	'remove-image-metadata': { ar: 'حذف البيانات', en: 'Remove details' },
	'remove-duplicates': { ar: 'حذف المكرر', en: 'Remove duplicates' },
	'clean-data': { ar: 'تنظيف البيانات', en: 'Clean data' },
	'trim-media': { ar: 'قص المقطع', en: 'Trim' },
	'mute-video': { ar: 'كتم الصوت', en: 'Mute' },
	'rotate-video': { ar: 'تدوير الفيديو', en: 'Rotate video' },
	'video-to-mp3': { ar: 'استخراج الصوت', en: 'Extract audio' }
};
/** What the tool page's main button says: the action, in a word or two. */
export const actionOf = (id: string, lang: Lang): string =>
	VERBS[id]?.[lang] ?? (CONVERT.has(groupOf.get(id) ?? '') ? { ar: 'تحويل', en: 'Convert' }[lang] : { ar: 'تنفيذ', en: 'Apply' }[lang]);
