// Point d'entrée du serveur en production (Docker).
// L'application est servie en HTTP sur le réseau local, sans proxy devant :
// on le déclare explicitement, sinon adapter-node suppose du HTTPS, ce qui
// casse la protection CSRF des formulaires et les cookies.
import http from 'node:http';

process.env.PROTOCOL_HEADER = 'x-noscomptes-proto';
const { handler } = await import('./build/handler.js');

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

const server = http.createServer((req, res) => {
	req.headers['x-noscomptes-proto'] = 'http';
	handler(req, res, () => {
		res.statusCode = 404;
		res.end('Not found');
	});
});

server.listen(port, host, () => console.log(`[noscomptes] en écoute sur http://${host}:${port}`));

// Arrêt propre (docker stop)
for (const signal of ['SIGTERM', 'SIGINT']) {
	process.on(signal, () => {
		server.close(() => process.exit(0));
		setTimeout(() => process.exit(0), 5000).unref();
	});
}
