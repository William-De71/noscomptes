import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { startAutoBackup } from '#lib/server/backup.ts';
import { initDatabase } from '#lib/server/db/index.ts';
import { runAutoMoves } from '#lib/server/goals.ts';
import { startUpdateCheck } from '#lib/server/update.ts';
import {
	authEnabled,
	isAllowedAddress,
	isValidSession,
	SESSION_COOKIE
} from '#lib/server/security.ts';

export const init: ServerInit = () => {
	initDatabase();
	startAutoBackup();
	startUpdateCheck();
	// Versements mensuels automatiques des objectifs (rattrapés au démarrage, puis vérifiés toutes les heures)
	const autoMoves = () => {
		try {
			const n = runAutoMoves();
			if (n) console.log(`[noscomptes] objectifs : ${n} versement${n > 1 ? 's' : ''} mensuel${n > 1 ? 's' : ''} affecté${n > 1 ? 's' : ''}`);
		} catch (e) {
			console.error('[noscomptes] objectifs : versements mensuels impossibles', e);
		}
	};
	autoMoves();
	setInterval(autoMoves, 3_600_000).unref();
};

// /certificat : installer l'autorité HTTPS sur un appareil, avant toute connexion
const PUBLIC_PATHS = ['/login', '/health', '/certificat', '/certificat/noscomptes-ca.cer'];

export const handle: Handle = async ({ event, resolve }) => {
	// 1. Réseau local uniquement
	const address = event.getClientAddress();
	if (!isAllowedAddress(address)) {
		console.warn(`[noscomptes] accès refusé depuis ${address}`);
		return new Response('Accès réservé au réseau local.', { status: 403 });
	}

	// 2. Session
	const path = event.url.pathname;
	const isPublic = PUBLIC_PATHS.includes(path) || path.startsWith('/_app/');
	event.locals.authenticated = !authEnabled() || isValidSession(event.cookies.get(SESSION_COOKIE));
	if (!isPublic && !event.locals.authenticated) {
		const target = path === '/' ? '' : `?redirect=${encodeURIComponent(path + event.url.search)}`;
		redirect(303, `/login${target}`);
	}

	// 3. Thème clair/sombre posé côté serveur, sans flash au chargement
	const theme = event.cookies.get('theme');
	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('%theme%', theme === 'dark' || theme === 'light' ? theme : '')
	});

	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'no-referrer');
	return response;
};
