/**
 * Shows an editor's tools in the tool page's side pane (id="side-slot") when there are two panes;
 * on a phone they stay above the page they work on. For Svelte's {@attach}.
 */
export function toSide(node: HTMLElement) {
	const home = document.createComment('tools');
	node.before(home);
	const wide = matchMedia('(min-width: 600px)');
	const place = () => {
		const slot = document.getElementById('side-slot');
		if (wide.matches && slot) slot.append(node);
		else home.after(node);
	};
	// The pane is drawn in the same update as the editor: wait until it is there.
	queueMicrotask(place);
	wide.addEventListener('change', place);
	return () => {
		wide.removeEventListener('change', place);
		if (home.isConnected) home.after(node); // back where Svelte will remove it
		home.remove();
	};
}
