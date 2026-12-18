<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { AdminError, api } from '#lib/admin/api.ts';
	import { adminLang } from '#lib/admin/lang.svelte.ts';

	const lang = $derived(adminLang.lang);
	let password = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = null;
		try {
			await api('/api/admin/login', { method: 'POST', body: { password } });
			password = '';
			await goto(resolve('/admin') + '/');
		} catch (err) {
			const code = err instanceof AdminError ? err.code : 'unknown';
			error = t(lang, ['wrong', 'too-many', 'busy', 'not-found', 'offline'].includes(code) ? `admin.err.${code as 'wrong'}` : 'admin.err.unknown');
		} finally {
			busy = false;
		}
	}
</script>

<form class="login" onsubmit={submit}>
	<h1>{t(lang, 'admin.login')}</h1>
	<label class="field">
		<span>{t(lang, 'admin.password')}</span>
		<input
			type="password"
			bind:value={password}
			autocomplete="current-password"
			required
			maxlength="256"
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? 'login-err' : undefined}
		/>
	</label>
	{#if error}<p id="login-err" class="err" role="alert">{error}</p>{/if}
	<button class="btn btn-primary" type="submit" disabled={busy || !password}>{t(lang, 'admin.signIn')}</button>
</form>

<style>
	.login {
		max-width: 24rem;
		margin: var(--space-8) auto;
		display: grid;
		gap: var(--space-4);
		padding: var(--space-6);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	h1 {
		font-size: 1.3rem;
	}
	.field {
		display: grid;
		gap: var(--space-1);
		font-weight: 600;
	}
	input {
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		font-size: 1rem;
	}
	.err {
		color: var(--danger, #b42318);
	}
</style>
