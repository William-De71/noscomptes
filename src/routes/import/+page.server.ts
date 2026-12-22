import { error, fail, redirect } from '@sveltejs/kit';
import { intId } from '#lib/server/forms.ts';
import { listImports, stageFile, undoImport } from '#lib/server/import/index.ts';
import type { Actions, PageServerLoad } from './$types';

const MAX_SIZE = 10 * 1024 * 1024;

export const load: PageServerLoad = ({ url }) => {
	const list = listImports();
	// Seul le dernier import de chaque compte peut être annulé (les soldes ajustés s'enchaînent)
	const latest = new Set<number>();
	const seen = new Set<string>();
	for (const i of list) if (!seen.has(i.accountName)) [seen.add(i.accountName), latest.add(i.id)];

	const p = url.searchParams;
	const n = (k: string) => Number(p.get(k) ?? 0) || 0;
	return {
		imports: list.map((i) => ({ ...i, canUndo: latest.has(i.id) })),
		excel: p.has('excel')
			? { added: n('ajoutees'), categorized: n('categorisees'), transfers: n('virements'), unmatched: n('sanscontrepartie'), unchanged: n('inchangees'), budgets: n('budgets'), recurring: n('echeances'), categories: n('categories') }
			: null,
		result: p.has('ajoutees') && !p.has('excel')
			? { added: n('ajoutees'), linked: n('rapprochees'), skipped: n('doublons'), ignored: n('ignorees'), adjusted: p.get('solde') }
			: null
	};
};

export const actions: Actions = {
	analyser: async ({ request }) => {
		const data = await request.formData();
		const file = data.get('file');
		if (!(file instanceof File) || file.size === 0) return fail(400, { error: 'Choisis un fichier de relevé.' });
		if (file.size > MAX_SIZE) return fail(400, { error: 'Fichier trop volumineux (10 Mo maximum).' });
		const bytes = new Uint8Array(await file.arrayBuffer());
		const token = stageFile(bytes, file.name);
		// Classeur Excel (archive ZIP « PK… ») : assistant d'import de l'historique
		const isXlsx = /\.xls[xm]$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
		redirect(303, isXlsx ? `/import/excel?jeton=${token}` : `/import/apercu?jeton=${token}`);
	},

	annuler: async ({ request }) => {
		const id = intId(String((await request.formData()).get('id')));
		if (!id) error(400);
		const item = listImports().find((i) => i.id === id);
		const latestForAccount = listImports().find((i) => i.accountName === item?.accountName);
		if (!item || latestForAccount?.id !== id) return fail(400, { error: 'Annule d’abord les imports plus récents de ce compte.' });
		undoImport(id);
		redirect(303, '/import');
	}
};
