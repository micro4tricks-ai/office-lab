/** An answer the page can explain (the codes of server/app/errors.py, and a few of the app's own). */
export class ToolError extends Error {
	constructor(code, message = code) {
		super(message);
		this.code = code;
	}
}
export const STATUS = { 'bad-options': 422, 'wrong-type': 415, corrupted: 422, password: 422, drm: 422, nothing: 422, engine: 424, cancelled: 499, unreachable: 502, timeout: 504 };
