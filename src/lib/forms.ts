import { enhance } from '$app/forms';
import type { SubmitFunction } from '$app/forms';
import { fromAction } from 'svelte/attachments';

/** `enhance` de SvelteKit en version « attachment » : <form {@attach enhanced()}> */
export const enhanced = (submit?: SubmitFunction<any, any>) => fromAction(enhance, () => submit);

/** Demande confirmation avant d'envoyer le formulaire. */
export const confirmed = (message: string) =>
	enhanced(({ cancel }) => {
		if (!confirm(message)) cancel();
	});
