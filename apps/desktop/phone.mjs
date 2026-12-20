/**
 * Pictures from the phone, over the home network: while the window with the code is open, a small page
 * is served to whoever has the address inside the code (a random key). Nothing goes through the
 * internet. It closes with the window, or after ten quiet minutes.
 */
import { randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { serveList } from './desk.mjs';
import { jobFolder } from './temp.mjs';

const MAX_FILE = 300 * 1024 * 1024;
const MAX_FILES = 200;
const MAX_ALL = 3 * 1024 * 1024 * 1024;
const QUIET = 10 * 60_000;

/** This computer's addresses on the local network, the likeliest first (not those of virtual machines and VPNs). */
export function addresses(nets = networkInterfaces()) {
	const out = [];
	// Only addresses of private networks: a computer that sits on the internet itself opens no door there.
	for (const [name, list] of Object.entries(nets))
		for (const n of list ?? []) {
			if (n.family !== 'IPv4' || n.internal || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address)) continue;
			const virtual = /vethernet|wsl|docker|virtual|vmware|vbox|tailscale|warp|vpn|tun|tap|zerotier|^br-|^veth/i.test(name);
			const wifi = /wi-?fi|wlan|^wl/i.test(name);
			out.push({ address: n.address, score: (virtual ? -8 : 0) + (wifi ? 2 : 0) + (n.address.startsWith('192.168.') ? 1 : 0) });
		}
	return out.sort((a, b) => b.score - a.score).map((x) => x.address);
}

const page = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>المعمل</title>
<style>body{font:18px/1.7 system-ui,sans-serif;margin:0;padding:24px;background:#eceff3;color:#16202a;text-align:center}main{max-width:420px;margin:auto;background:#fff;border-radius:22px;padding:26px 20px}h1{font-size:22px;margin:0 0 4px}p{color:#4a5966;margin:6px 0}small{display:block;direction:ltr;color:#4a5966}label{display:block;background:#0f6e66;color:#fff;border-radius:99px;padding:15px;font-weight:700;margin:16px 0 0}label.b{background:#dcedeb;color:#0b4f49}input{position:absolute;opacity:0;width:1px;height:1px}#s{font-weight:700;margin-top:16px;min-height:1.7em}progress{width:100%;height:10px}</style></head>
<body><main><h1>إرسال الصور إلى الحاسوب</h1><p>تصل الصور مباشرة عبر شبكتك، ولا تمر بالإنترنت.</p><small>Send pictures to your computer, over your own network.</small>
<label>اختيار صور · Choose pictures<input id="f" type="file" accept="image/*,application/pdf" multiple></label><label class="b">التقاط صورة · Take a photo<input id="c" type="file" accept="image/*" capture="environment"></label>
<p id="s" role="status"></p><progress id="p" max="1" value="0" hidden></progress></main>
<script>var s=document.getElementById('s'),p=document.getElementById('p'),sent=0;
function one(f){return new Promise(function(ok,no){var x=new XMLHttpRequest();x.open('POST','file?name='+encodeURIComponent(f.name||'photo.jpg'));x.upload.onprogress=function(e){p.value=e.loaded/e.total};x.onload=function(){x.status==200?ok():no()};x.onerror=no;x.send(f)})}
async function go(e){var l=[].slice.call(e.target.files);e.target.value='';p.hidden=false;for(var i=0;i<l.length;i++){s.textContent='جارٍ الإرسال '+(i+1)+' من '+l.length+' · Sending';try{await one(l[i]);sent++}catch(_){s.textContent='انقطع الاتصال. اترك النافذة مفتوحة على الحاسوب وأعد المحاولة. · Connection lost';p.hidden=true;return}}p.hidden=true;s.textContent='تم. وصلت '+sent+' · Done'}
f.onchange=c.onchange=go;</script></body></html>`;

let live = null;

export async function closePhone() {
	const l = live;
	live = null;
	if (!l) return;
	clearTimeout(l.alarm);
	for (const s of l.servers) {
		s.close();
		s.closeAllConnections();
	}
	await rm(l.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}

export async function openPhone() {
	await closePhone();
	const key = randomBytes(12).toString('base64url');
	const dir = await jobFolder();
	mkdirSync(join(dir, 'in'));
	const me = { dir, files: [], servers: [], alarm: null, started: 0, bytes: 0, phone: null };
	const quiet = () => {
		clearTimeout(me.alarm);
		me.alarm = setTimeout(() => live === me && closePhone(), QUIET);
	};
	const handle = async (req, res) => {
		const url = new URL(req.url, 'http://x');
		const end = (code, body = '', type = 'text/plain') => {
			res.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" });
			res.end(body);
		};
		const isPage = url.pathname === `/${key}/` && req.method === 'GET';
		if (!isPage && !(url.pathname === `/${key}/file` && req.method === 'POST')) return end(404);
		// The first phone that opens the page has it: someone who saw the address later does not get in.
		me.phone ??= req.socket.remoteAddress;
		if (me.phone !== req.socket.remoteAddress) return end(403);
		if (isPage) return quiet(), end(200, page, 'text/html');
		quiet();
		if (Number(req.headers['content-length'] ?? 0) > MAX_FILE || me.started >= MAX_FILES) return end(413);
		// Each file in a folder of its own: two phones' "image.jpg" do not meet.
		const own = join(dir, 'in', String(me.started++));
		mkdirSync(own);
		const name = basename((url.searchParams.get('name') ?? '').replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')).slice(-120).replace(/[. ]+$/, '') || 'photo.jpg';
		const path = join(own, name);
		let size = 0;
		try {
			await pipeline(
				req,
				async function* (pieces) {
					for await (const p of pieces) {
						me.bytes += p.length;
						if ((size += p.length) > MAX_FILE || me.bytes > MAX_ALL) throw new Error('too big');
						quiet();
						yield p;
					}
				},
				createWriteStream(path)
			);
			me.files.push(path);
			end(200);
		} catch {
			await rm(own, { recursive: true, force: true }).catch(() => {});
			if (!res.headersSent) end(413);
		}
	};
	live = me;
	quiet();
	// One door on each private address, not on all of the computer's addresses.
	const urls = [];
	for (const address of addresses()) {
		const server = createServer(handle);
		server.requestTimeout = 15 * 60_000; // a slow network may take long for one picture, but not for ever
		try {
			await new Promise((ok, no) => server.once('error', no).listen(0, address, ok));
		} catch {
			continue;
		}
		me.servers.push(server);
		urls.push(`http://${address}:${server.address().port}/${key}/`);
	}
	return urls;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** POST /api/phone opens, GET lists what came (and gives each file by number), DELETE closes. */
export async function answerPhone(req, path) {
	const [what, n] = path.split('/');
	if (what !== 'phone') return null;
	if (req.method === 'POST') return json({ urls: await openPhone() });
	if (req.method === 'DELETE') return closePhone(), json({});
	return live ? serveList(live.files, n) : json([], 410);
}
