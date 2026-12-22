// État du HTTPS local (certificats créés par server.js, voir tls.js à la racine).
import { X509Certificate } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TLS_DIR, TLS_HOSTS } from '$app/env/private';

export type TlsInfo = {
	/** HTTPS configuré (TLS_HOSTS) et certificats présents */
	enabled: boolean;
	hosts: string[];
	ca: { fingerprint: string; validTo: string } | null;
	server: { validTo: string } | null;
};

const read = (name: string) => {
	const file = TLS_DIR ? join(TLS_DIR, name) : null;
	return file && existsSync(file) ? new X509Certificate(readFileSync(file)) : null;
};

export function tlsInfo(): TlsInfo {
	const ca = TLS_HOSTS ? read('ca.crt') : null;
	const server = TLS_HOSTS ? read('server.crt') : null;
	return {
		enabled: Boolean(ca && server),
		hosts: (TLS_HOSTS ?? '').split(/[\s,;]+/).filter(Boolean),
		ca: ca ? { fingerprint: ca.fingerprint256, validTo: ca.validToDate.toISOString().slice(0, 10) } : null,
		server: server ? { validTo: server.validToDate.toISOString().slice(0, 10) } : null
	};
}

/** Certificat de l'autorité au format DER (.cer), reconnu par Android, iOS, Windows et Linux. */
export function caDer() {
	const ca = TLS_HOSTS ? read('ca.crt') : null;
	return ca ? ca.raw : null;
}
