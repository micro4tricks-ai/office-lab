import { levelsOf, lightOf, type CV, type Light } from './light';
import type { Filter } from './enhance';
import { isWhole, MARGIN, pageSize, type Quad } from './geometry';

/**
 * Cuts, flattens, turns and cleans a page on the graphics chip, in one pass. On a phone this is many
 * times faster than doing it pixel by pixel; only the light map (from a 700-pixel copy) is worked out by OpenCV.
 */
const VERTEX = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform sampler2D photo, light, around;
uniform mat3 toPhoto;   // flat page (0..1) -> photo (0..1)
uniform mat3 toPage;    // what is drawn (0..1) -> flat page (0..1): half, turn, tilt
uniform vec2 pixel;     // one drawn pixel, in photo units
uniform int look;       // 0 original, 1 colour, 2 gray, 3 black and white, 4 shadow, 5 whiteboard
uniform vec3 level;     // black, white, gamma
uniform float more;
vec3 at(vec2 page){ vec3 h = toPhoto * vec3(page, 1.0); return texture(photo, h.xy / h.z, -0.7).rgb; }
float gray(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
	vec2 page = clamp((toPage * vec3(uv, 1.0)).xy, 0.0, 1.0);
	vec3 c = at(page);
	if (look == 0) { color = vec4(c, 1.0); return; }
	vec3 l = max(texture(light, page).rgb, vec3(0.02));
	if (look == 3) {
		// A little blur against grain, then by what is around each point.
		// In poor light the grain is loud once the page is made bright: it is smoothed over a wider
		// patch there, and a point must be darker than its surroundings by more before it counts as ink.
		float dimBw = 1.0 - smoothstep(0.35, 0.6, gray(l));
		vec2 s = pixel * (0.75 + 0.5 * dimBw);
		float g = gray(c / l) * 0.4;
		g += 0.15 * (gray(at(page + vec2(s.x, 0.0)) / l) + gray(at(page - vec2(s.x, 0.0)) / l) + gray(at(page + vec2(0.0, s.y)) / l) + gray(at(page - vec2(0.0, s.y)) / l));
		if (dimBw > 0.0) {
			float far = gray(at(page + s) / l) + gray(at(page - s) / l) + gray(at(page + vec2(s.x, -s.y)) / l) + gray(at(page + vec2(-s.x, s.y)) / l);
			g = mix(g, g * 0.6 + far * 0.1, dimBw);
		}
		float mean = texture(around, page).r;
		color = vec4(vec3(g > mean - (0.055 + 0.045 * dimBw) && g > 0.31 ? 1.0 : 0.0), 1.0);
		return;
	}
	float dim = 1.0 - smoothstep(0.35, 0.6, gray(l));
	if (dim > 0.0) {
		// Poor light brings grain, and making the page bright makes the grain loud: smooth it first.
		vec3 near = at(page + vec2(pixel.x, 0.0)) + at(page - vec2(pixel.x, 0.0)) + at(page + vec2(0.0, pixel.y)) + at(page - vec2(0.0, pixel.y));
		vec3 far = at(page + pixel) + at(page - pixel) + at(page + vec2(pixel.x, -pixel.y)) + at(page + vec2(-pixel.x, pixel.y));
		c = mix(c, (c * 4.0 + near * 2.0 + far) / 16.0, dim);
	}
	vec3 e = min(c / l, 1.0);
	if (look == 2) { e = vec3(gray(e)); }
	if (look != 4) e = pow(clamp((e - level.x) / (level.y - level.x), 0.0, 1.0), vec3(level.z));
	if (look == 1 || look == 5) {
		float top = max(e.r, max(e.g, e.b)), low = min(e.r, min(e.g, e.b));
		float k = 0.25 + (more - 0.25) * clamp((top - low - 0.07) / 0.165, 0.0, 1.0);
		e = clamp(vec3(top) - (vec3(top) - e) * k, 0.0, 1.0);
	}
	color = vec4(e, 1.0);
}`;

type M3 = [number, number, number, number, number, number, number, number, number]; // by rows
const mul = (a: M3, b: M3) => Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((s, k) => s + a[3 * Math.floor(i / 3) + k] * b[3 * k + (i % 3)], 0)) as M3;
const columns = (m: M3) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

/** The unit square onto a quad (both in 0..1), with perspective. */
export function squareTo(q: Quad): M3 {
	const [a, b, c, d] = q;
	const sx = a.x - b.x + c.x - d.x;
	const sy = a.y - b.y + c.y - d.y;
	const [dx1, dy1, dx2, dy2] = [b.x - c.x, b.y - c.y, d.x - c.x, d.y - c.y];
	const det = dx1 * dy2 - dx2 * dy1;
	const g = (sx * dy2 - dx2 * sy) / det;
	const h = (dx1 * sy - sx * dy1) / det;
	return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h, 1];
}

/** What is drawn → the flat page: the chosen half, quarter turns, and a few degrees of tilt. */
export function drawnTo(half: 'left' | 'right' | undefined, turns: number, degrees: number, w: number, h: number): M3 {
	let m: M3 = half ? [0.5, 0, half === 'right' ? 0.5 : 0, 0, 1, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1];
	const n = ((turns % 4) + 4) % 4;
	const back: M3[] = [
		[1, 0, 0, 0, 1, 0, 0, 0, 1],
		[0, 1, 0, -1, 0, 1, 0, 0, 1],
		[-1, 0, 1, 0, -1, 1, 0, 0, 1],
		[0, -1, 1, 1, 0, 0, 0, 0, 1]
	];
	m = mul(m, back[n]);
	if (Math.abs(degrees) >= 0.1) {
		// Anticlockwise on the screen by `degrees`, about the middle, in real proportions (w × h is the drawn size).
		const r = (degrees * Math.PI) / 180;
		const [c, s, k] = [Math.cos(r), Math.sin(r), w / h];
		m = mul(m, [c, -s / k, 0.5 - 0.5 * c + (0.5 * s) / k, s * k, c, 0.5 - 0.5 * s * k - 0.5 * c, 0, 0, 1]);
	}
	return m;
}

const LOOKS: Record<Filter, number> = { original: 0, color: 1, gray: 2, bw: 3, shadow: 4, board: 5 };
export type Plan = { quad: Quad; turns: number; tilt: number; filter: Filter; half?: 'left' | 'right'; size?: { width: number; height: number } };

export class Painter {
	private canvas = new OffscreenCanvas(16, 16);
	private gl: WebGL2RenderingContext;
	private program: WebGLProgram;
	private photo: WebGLTexture;
	private w = 1;
	private h = 1;

	constructor() {
		const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
		if (!gl) throw new Error('no WebGL 2');
		this.gl = gl;
		const program = gl.createProgram()!;
		for (const [type, text] of [
			[gl.VERTEX_SHADER, VERTEX],
			[gl.FRAGMENT_SHADER, FRAGMENT]
		] as const) {
			const s = gl.createShader(type)!;
			gl.shaderSource(s, text);
			gl.compileShader(s);
			gl.attachShader(program, s);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`shader: ${gl.getProgramInfoLog(program)}`);
		this.program = program;
		gl.useProgram(program);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
		const p = gl.getAttribLocation(program, 'p');
		gl.enableVertexAttribArray(p);
		gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
		this.photo = this.texture();
		['photo', 'light', 'around'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(program, n), i));
	}
	get lost() {
		return this.gl.isContextLost();
	}
	private texture() {
		const gl = this.gl;
		const t = gl.createTexture()!;
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		return t;
	}

	/** The photo to work on (the caller still owns the bitmap). */
	load(bmp: ImageBitmap) {
		const gl = this.gl;
		if (Math.max(bmp.width, bmp.height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error('photo too big for the graphics chip');
		[this.w, this.h] = [bmp.width, bmp.height];
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.photo);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
		gl.generateMipmap(gl.TEXTURE_2D);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
	}

	private draw(width: number, height: number, toPhoto: M3, toPage: M3, filter: Filter, light?: Light) {
		const gl = this.gl;
		const u = (n: string) => gl.getUniformLocation(this.program, n);
		this.canvas.width = width;
		this.canvas.height = height;
		gl.viewport(0, 0, width, height);
		gl.uniformMatrix3fv(u('toPhoto'), false, columns(toPhoto));
		gl.uniformMatrix3fv(u('toPage'), false, columns(toPage));
		gl.uniform2f(u('pixel'), 1 / width, 1 / height);
		gl.uniform1i(u('look'), LOOKS[filter]);
		const made: WebGLTexture[] = [];
		if (light) {
			const { black, white, gamma, more } = levelsOf(filter, light);
			gl.uniform3f(u('level'), black / 255, white / 255, gamma);
			gl.uniform1f(u('more'), more);
			for (const [i, map] of [light.paper, light.around].entries()) {
				gl.activeTexture(gl.TEXTURE1 + i);
				made.push(this.texture());
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map);
			}
		}
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		for (const t of made) gl.deleteTexture(t);
		if (gl.getError() || gl.isContextLost()) throw new Error('the graphics chip gave up');
	}
	private read(width: number, height: number): ImageData {
		const gl = this.gl;
		const px = new Uint8Array(width * height * 4);
		gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
		// Rows come bottom first.
		const out = new ImageData(width, height);
		for (let y = 0; y < height; y++) out.data.set(px.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
		return out;
	}

	/** The finished page. `straighten` is asked for the tilt of the text on a small flat copy. */
	page(cv: CV, plan: Plan, straighten?: (small: ImageData) => number): { canvas: OffscreenCanvas; tilt: number } {
		const { quad, filter, half, turns } = plan;
		const flat = plan.size ?? pageSize(quad, this.w, this.h);
		let m = squareTo(quad.map((p) => ({ x: p.x / this.w, y: p.y / this.h })) as Quad);
		if (!isWhole(quad, this.w, this.h)) {
			// A hair inside the edges, or a line of the desk stays along them.
			const [mx, my] = [flat.width, flat.height].map((v) => (MARGIN * Math.max(flat.width, flat.height)) / v);
			m = mul(m, [1 / (1 + 2 * mx), 0, mx / (1 + 2 * mx), 0, 1 / (1 + 2 * my), my / (1 + 2 * my), 0, 0, 1]);
		}
		const wide = half ? flat.width / 2 : flat.width;
		let [width, height] = turns % 2 ? [flat.height, wide] : [wide, flat.height];
		// Small pages in black and white are drawn larger: at one pixel a stroke, thin Arabic letters close up.
		const k = filter === 'bw' ? Math.max(1, 2480 / Math.max(width, height)) : 1;
		[width, height] = [Math.round(width * k), Math.round(height * k)];

		let tilt = plan.tilt;
		if (straighten) {
			const s = 1000 / Math.max(width, height);
			const [sw, sh] = [Math.round(width * s), Math.round(height * s)];
			this.draw(sw, sh, m, drawnTo(half, turns, 0, sw, sh), 'original');
			tilt = straighten(this.read(sw, sh));
		}
		let light: Light | undefined;
		if (filter !== 'original') {
			const s = 700 / Math.max(flat.width, flat.height);
			const [sw, sh] = [Math.max(8, Math.round(flat.width * s)), Math.max(8, Math.round(flat.height * s))];
			this.draw(sw, sh, m, drawnTo(undefined, 0, 0, sw, sh), 'original');
			light = lightOf(cv, this.read(sw, sh));
		}
		this.draw(width, height, m, drawnTo(half, turns, tilt, width, height), filter, light);
		return { canvas: this.canvas, tilt };
	}
}
