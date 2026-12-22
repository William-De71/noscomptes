// Point d'entrée du serveur en production (Docker).
//
// Sans TLS_HOSTS : HTTP simple sur le réseau local.
// Avec TLS_HOSTS (adresses du serveur) : HTTPS avec un certificat généré en
// local (voir tls.js), sur le même port. Une connexion HTTP sur ce port est
// redirigée vers HTTPS, sauf la page /certificat (installer l'autorité sur un
// nouvel appareil) et /health (contrôle de santé du conteneur).
//
// Le protocole est transmis à l'application par un en-tête interne : sinon
// adapter-node suppose du HTTPS, ce qui casse la protection CSRF et les cookies.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { ensureCertificates, parseHosts } from './tls.js';

const PROTO = 'x-noscomptes-proto';
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
const hosts = process.env.TLS_HOSTS ? parseHosts(process.env.TLS_HOSTS) : null;
const tlsDir = resolve(process.env.TLS_DIR || join(dirname(process.env.DATABASE_PATH || 'data/noscomptes.db'), 'tls'));

// À fixer avant de charger l'application, qui lit l'environnement au démarrage
process.env.PROTOCOL_HEADER = PROTO;
process.env.TLS_DIR = tlsDir;
const { handler } = await import('./build/handler.js');

const serve = (proto) => (req, res) => {
	// Un client ne peut pas imposer le protocole
	req.headers[PROTO] = proto;
	handler(req, res, () => {
		res.statusCode = 404;
		res.end('Not found');
	});
};

// Accessible en HTTP même quand HTTPS est actif
const HTTP_ALLOWED = /^\/(health|certificat(\/.*)?|_app\/.*|favicon\.svg|icon-[\w-]+\.png)$/;

let server;
if (!hosts) {
	server = http.createServer(serve('http'));
	server.listen(port, host, () => console.log(`[noscomptes] en écoute sur http://${host}:${port}`));
} else {
	let certs = ensureCertificates(tlsDir, hosts);
	if (certs.caRenewed)
		console.log('[noscomptes] HTTPS : nouvelle autorité locale créée ; installe-la sur chaque appareil (page /certificat)');
	const secure = https.createServer({ key: certs.key, cert: certs.cert, minVersion: 'TLSv1.2' }, serve('https'));
	const plain = http.createServer((req, res) => {
		const path = (req.url || '/').split('?')[0];
		if (HTTP_ALLOWED.test(path)) return serve('http')(req, res);
		// Redirection vers la même adresse en HTTPS, si c'est une adresse du certificat
		const asked = /^(\[[0-9a-f:.]+\]|[\w.-]+)(:\d+)?$/i.exec(req.headers.host || '');
		const name = asked?.[1].replace(/^\[|\]$/g, '').toLowerCase();
		const target = asked && hosts.includes(name) ? asked[0] : `${hosts[0].includes(':') ? `[${hosts[0]}]` : hosts[0]}:${port}`;
		res.writeHead(301, { Location: `https://${target}${req.url || '/'}` });
		res.end();
	});

	// Un seul port : le premier octet dit s'il s'agit d'une poignée de main TLS (0x16)
	server = net.createServer((socket) => {
		socket.once('readable', () => {
			const first = socket.read(1);
			if (!first) return socket.destroy();
			socket.unshift(first);
			socket.setTimeout(0); // chaque serveur gère ensuite ses propres délais
			(first[0] === 0x16 ? secure : plain).emit('connection', socket);
		});
		socket.on('error', () => socket.destroy());
		// Connexion ouverte sans rien envoyer : fermée au bout de 10 s
		socket.setTimeout(10_000, () => socket.destroy());
	});
	server.listen(port, host, () =>
		console.log(`[noscomptes] en écoute sur https://${host}:${port} (certificat pour ${hosts.join(', ')})`)
	);

	// Renouvellement automatique du certificat serveur, vérifié chaque jour
	setInterval(() => {
		try {
			certs = ensureCertificates(tlsDir, hosts);
			if (certs.changed) {
				secure.setSecureContext({ key: certs.key, cert: certs.cert });
				console.log('[noscomptes] HTTPS : certificat serveur renouvelé');
			}
		} catch (e) {
			console.error('[noscomptes] HTTPS : renouvellement impossible', e);
		}
	}, 86_400_000).unref();
}

// Arrêt propre (docker stop)
for (const signal of ['SIGTERM', 'SIGINT']) {
	process.on(signal, () => {
		server.close(() => process.exit(0));
		setTimeout(() => process.exit(0), 5000).unref();
	});
}
