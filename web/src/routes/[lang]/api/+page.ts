import { LANGS } from '#lib/registry/types.ts';
import type { EntryGenerator } from './$types';

// Not linked inside the apps; its address keeps working.
export const entries: EntryGenerator = () => LANGS.map((lang) => ({ lang }));
