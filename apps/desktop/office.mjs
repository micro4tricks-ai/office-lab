/** Office files to PDF with LibreOffice, in a profile of our own (the person's LibreOffice is not touched). */
import { app } from 'electron';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ToolError } from './error.mjs';
import { run } from './run.mjs';

const CALC = ['xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'numbers'];
const IMPRESS = ['ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'odp', 'key'];
const DRAW = ['odg', 'pub', 'vsd', 'vsdx', 'svg', 'emf', 'wmf'];
export const ANY_OFFICE = ['doc', 'docx', 'docm', 'dot', 'dotx', 'odt', 'ott', 'rtf', 'txt', 'wpd', 'wps', 'hwp', 'pages', ...CALC, ...IMPRESS, ...DRAW];
const exportFilter = (ext) => `${CALC.includes(ext) ? 'calc' : IMPRESS.includes(ext) ? 'impress' : DRAW.includes(ext) ? 'draw' : 'writer'}_pdf_Export`;

/**
 * Turning the pages sideways has no command-line switch: this macro does it. It is the only macro
 * that runs; macros inside the documents never do (MacroExecutionMode 0).
 */
const MACRO = `Sub Convert(src As String, dst As String, filter As String, onePage As Boolean, pdfa As Long)
	On Error Goto Done
	Dim o(2) As New com.sun.star.beans.PropertyValue
	o(0).Name = "Hidden" : o(0).Value = True
	o(1).Name = "ReadOnly" : o(1).Value = True
	o(2).Name = "MacroExecutionMode" : o(2).Value = 0
	doc = StarDesktop.loadComponentFromURL(src, "_blank", 0, o())
	If HasUnoInterfaces(doc, "com.sun.star.style.XStyleFamiliesSupplier") Then
		If doc.StyleFamilies.hasByName("PageStyles") Then
			styles = doc.StyleFamilies.getByName("PageStyles")
			For i = 0 To styles.Count - 1
				s = styles.getByIndex(i)
				w = s.Width
				h = s.Height
				If h - w > 0 Then
					s.IsLandscape = True
					s.Width = h
					s.Height = w
				End If
			Next
		End If
	End If
	Dim d(1) As New com.sun.star.beans.PropertyValue
	d(0).Name = "SinglePageSheets" : d(0).Value = onePage
	d(1).Name = "SelectPdfVersion" : d(1).Value = pdfa
	Dim e(1) As New com.sun.star.beans.PropertyValue
	e(0).Name = "FilterName" : e(0).Value = filter
	e(1).Name = "FilterData" : e(1).Value = d()
	doc.storeToURL(dst, e())
	doc.close(True)
Done:
	StarDesktop.terminate()
End Sub
`;
const xml = (type, dtd, body) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE ${type} PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "${dtd}">\n${body}`;
const text = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * What a document may not do: load pictures or text from outside itself, follow links, run macros.
 * New versions refuse most of it by themselves; one already on the computer may be older.
 */
const SHUT = [
	['Common/Security/Scripting', 'BlockUntrustedRefererLinks', 'true'],
	['Common/Security/Scripting', 'MacroSecurityLevel', '3'],
	// "Never update links" is 0 in Writer and 1 in Calc (2 is "always" and "ask").
	['Writer/Content/Update', 'Link', '0'],
	['Calc/Content/Update', 'Link', '1'],
	['Inet/Settings', 'ooInetProxyType', '2'],
	['Inet/Settings', 'ooInetHTTPProxyName', '127.0.0.1'],
	['Inet/Settings', 'ooInetHTTPProxyPort', '1'],
	['Inet/Settings', 'ooInetHTTPSProxyName', '127.0.0.1'],
	['Inet/Settings', 'ooInetHTTPSProxyPort', '1'],
	['Inet/Settings', 'ooInetNoProxy', '']
];
const settings = () =>
	`<?xml version="1.0" encoding="UTF-8"?>\n<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n${SHUT.map(
		([path, name, value]) => `<item oor:path="/org.openoffice.${path.startsWith('Inet') ? '' : 'Office.'}${path}"><prop oor:name="${name}" oor:op="fuse"><value>${value}</value></prop></item>`
	).join('\n')}\n</oor:items>\n`;

async function profile() {
	// The folder carries a mark of the settings: other settings, a fresh profile.
	const dir = join(app.getPath('userData'), `office-profile-${createHash('sha256').update(settings() + MACRO).digest('hex').slice(0, 10)}`);
	const basic = join(dir, 'user', 'basic');
	mkdirSync(join(basic, 'Standard'), { recursive: true });
	// LibreOffice writes its own settings into the same file and keeps ours.
	const own = join(dir, 'user', 'registrymodifications.xcu');
	if (!existsSync(own)) await writeFile(own, settings());
	const lib = 'xmlns:library="http://openoffice.org/2000/library"';
	await writeFile(
		join(basic, 'Standard', 'OfficeLab.xba'),
		xml('script:module', 'module.dtd', `<script:module xmlns:script="http://openoffice.org/2000/script" script:name="OfficeLab" script:language="StarBasic">${text(MACRO)}</script:module>`)
	);
	await writeFile(
		join(basic, 'Standard', 'script.xlb'),
		xml('library:library', 'library.dtd', `<library:library ${lib} library:name="Standard" library:readonly="false" library:passwordprotected="false"><library:element library:name="OfficeLab"/></library:library>`)
	);
	await writeFile(
		join(basic, 'script.xlc'),
		xml('library:libraries', 'libraries.dtd', `<library:libraries ${lib} xmlns:xlink="http://www.w3.org/1999/xlink"><library:library library:name="Standard" library:link="false"/></library:libraries>`)
	);
	return pathToFileURL(dir).href;
}

export async function office(job, { soffice, env }, made) {
	const o = job.options;
	const out = job.out('pdf');
	const base = [`-env:UserInstallation=${await profile()}`, '--headless', '--norestore', '--nolockcheck', '--nodefault'];
	let said;
	if (o.landscape === true) {
		const args = [pathToFileURL(job.src).href, pathToFileURL(out).href, exportFilter(job.ext)].map((s) => `"${s}"`);
		const macro = `macro:///Standard.OfficeLab.Convert(${args.join(',')},${o.one_page === true ? 'True' : 'False'},${o.pdfa === true ? 2 : 0})`;
		[, said] = await run(job, soffice, [...base, macro], env);
	} else {
		const data = {};
		if (o.one_page === true) data.SinglePageSheets = { type: 'boolean', value: 'true' };
		if (o.pdfa === true) data.SelectPdfVersion = { type: 'long', value: '2' };
		const to = Object.keys(data).length ? `pdf:${exportFilter(job.ext)}:${JSON.stringify(data)}` : 'pdf';
		[, said] = await run(job, soffice, [...base, '--convert-to', to, '--outdir', dirname(out), job.src], env);
		const its = join(dirname(out), 'in.pdf');
		if (existsSync(its)) await rename(its, out);
	}
	if (!(await made(out))) throw new ToolError('corrupted', said.slice(-300));
	return out;
}
