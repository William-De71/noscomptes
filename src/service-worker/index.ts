// Service worker de l'application installée (PWA).
// Il ne garde en cache que les fichiers de l'application (scripts, styles,
// icônes), jamais les pages ni les données : tes comptes ne sont pas stockés sur
// le téléphone. Hors connexion, une page explique qu'il faut être sur le réseau local.
//
// Les navigateurs n'activent un service worker que sur une origine sûre (HTTPS
// ou localhost). Servie en HTTP sur le réseau local, l'application reste
// installable comme raccourci, sans ce cache.
import { assets, immutable } from '$app/manifest';
import { version } from '$app/env';
import { self } from '$app/service-worker';

const CACHE = `noscomptes-${version}`;
const FILES = [...immutable, ...assets].map((f) => new URL(f.path, self.registration.scope).pathname);
const CACHED = new Set(FILES);

const OFFLINE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nos Comptes · hors connexion</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;text-align:center;padding:24px}
@media (prefers-color-scheme:dark){body{background:#020617;color:#f1f5f9}p{color:#94a3b8}}
img{width:64px;height:64px;border-radius:16px}h1{font-size:1.25rem;margin:16px 0 8px}p{color:#64748b;max-width:22rem;margin:0 auto 20px}
button{font:inherit;border:0;border-radius:12px;padding:10px 18px;background:#4f46e5;color:#fff}
</style></head><body><main><img src="/icons/icon-192.png" alt=""><h1>Pas de connexion à Nos Comptes</h1>
<p>L’application n’est accessible que depuis le réseau local de la maison. Vérifie que le Wi-Fi est activé, puis réessaie.</p>
<button onclick="location.reload()">Réessayer</button></main></body></html>`;

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(FILES))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	// Fichiers de l'application : depuis le cache
	if (CACHED.has(url.pathname)) {
		event.respondWith(caches.match(url.pathname).then((hit) => hit ?? fetch(request)));
		return;
	}
	// Pages : toujours depuis le serveur ; page d'explication si le réseau manque
	if (request.mode === 'navigate') {
		event.respondWith(fetch(request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
	}
	// Le reste (données) passe directement par le réseau, sans cache
});
