// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** Home on a phone: the job or the full list that is open (the back button closes it). */
			home?: string;
		}
		// interface Platform {}
	}
}

export {};
