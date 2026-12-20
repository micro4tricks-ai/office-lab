import type { IconName } from './components/Ui.svelte';
import { kindOf, type Kind } from './suggest';

const ICONS: Record<Kind, IconName> = {
	pdf: 'file-pdf', image: 'image', sheet: 'table', word: 'file-text', slides: 'file-text', text: 'file-text',
	media: 'film-strip', ebook: 'book-open', archive: 'folder-simple', other: 'file'
};
/** The interface icon for a file's kind. */
export const fileIcon = (f: { name: string; type: string }): IconName => ICONS[kindOf(f as File)];
