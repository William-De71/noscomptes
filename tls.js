// Certificats HTTPS pour le réseau local, générés sans outil externe.
//
// - Une autorité locale (« Nos Comptes – autorité locale »), valable 10 ans, à
//   installer une fois sur chaque appareil. Elle est limitée (name constraints)
//   aux adresses du serveur : même si sa clé fuitait, elle ne permettrait pas
//   d'usurper un autre site sur les appareils qui lui font confiance.
// - Un certificat serveur signé par cette autorité, valable 397 jours et
//   renouvelé automatiquement 30 jours avant la fin : les appareils n'ont rien
//   à refaire.
// Les fichiers sont gardés dans <dossier de la base>/tls (clés en 0600).
import { createHash, generateKeyPairSync, randomBytes, sign, X509Certificate, createPrivateKey } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join } from 'node:path';

const DAY = 86_400_000;
const CA_DAYS = 3650;
const LEAF_DAYS = 397; // limite des navigateurs pour un certificat serveur
const RENEW_DAYS = 30;

// --- Encodage DER minimal ------------------------------------------------------

function len(n) {
	if (n < 0x80) return Buffer.from([n]);
	const bytes = [];
	for (let v = n; v > 0; v >>= 8) bytes.unshift(v & 0xff);
	return Buffer.from([0x80 | bytes.length, ...bytes]);
}
const tlv = (tag, ...parts) => {
	const body = Buffer.concat(parts);
	return Buffer.concat([Buffer.from([tag]), len(body.length), body]);
};
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
const explicit = (n, ...p) => tlv(0xa0 + n, ...p);
const octets = (b) => tlv(0x04, b);
const bits = (b, unused = 0) => tlv(0x03, Buffer.from([unused]), b);
const bool = (v) => tlv(0x01, Buffer.from([v ? 0xff : 0]));
const utf8 = (s) => tlv(0x0c, Buffer.from(s, 'utf8'));
function integer(b) {
	let i = 0;
	while (i < b.length - 1 && b[i] === 0) i++;
	b = b.subarray(i);
	return tlv(0x02, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
}
function oid(s) {
	const [a, b, ...rest] = s.split('.').map(Number);
	const out = [40 * a + b];
	for (const n of rest) {
		const chunk = [n & 0x7f];
		for (let v = n >> 7; v > 0; v >>= 7) chunk.unshift(0x80 | (v & 0x7f));
		out.push(...chunk);
	}
	return tlv(0x06, Buffer.from(out));
}
function time(d) {
	const p = (n) => String(n).padStart(2, '0');
	const s = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
	const y = d.getUTCFullYear();
	return y < 2050 ? tlv(0x17, Buffer.from(`${String(y).slice(2)}${s}`)) : tlv(0x18, Buffer.from(`${y}${s}`));
}

const OID = {
	ecdsaSha256: '1.2.840.10045.4.3.2',
	cn: '2.5.4.3',
	o: '2.5.4.10',
	basicConstraints: '2.5.29.19',
	keyUsage: '2.5.29.15',
	extKeyUsage: '2.5.29.37',
	serverAuth: '1.3.6.1.5.5.7.3.1',
	subjectAltName: '2.5.29.17',
	subjectKeyId: '2.5.29.14',
	authorityKeyId: '2.5.29.35',
	nameConstraints: '2.5.29.30'
};

const name = (cn) => seq(set(seq(oid(OID.o), utf8('Nos Comptes'))), set(seq(oid(OID.cn), utf8(cn))));
const ext = (id, critical, value) => seq(oid(id), ...(critical ? [bool(true)] : []), octets(value));

function ipBytes(ip) {
	if (isIP(ip) === 4) return Buffer.from(ip.split('.').map(Number));
	// IPv6 : développe « :: » puis 8 groupes de 16 bits
	const [head, tail = ''] = ip.split('::');
	const h = head ? head.split(':') : [];
	const t = tail ? tail.split(':') : [];
	const groups = ip.includes('::') ? [...h, ...Array(8 - h.length - t.length).fill('0'), ...t] : h;
	return Buffer.concat(groups.map((g) => { const b = Buffer.alloc(2); b.writeUInt16BE(parseInt(g, 16)); return b; }));
}
/** Noms alternatifs : dNSName [2] ou iPAddress [7] */
const generalName = (host) => (isIP(host) ? tlv(0x87, ipBytes(host)) : tlv(0x82, Buffer.from(host, 'ascii')));

/** Contraintes de nom de l'autorité : seulement ces adresses (IP exacte, nom et ses sous-domaines) */
function constraints(hosts) {
	const subtrees = hosts.map((h) => {
		const base = isIP(h) ? tlv(0x87, Buffer.concat([ipBytes(h), Buffer.alloc(ipBytes(h).length, 0xff)])) : tlv(0x82, Buffer.from(h, 'ascii'));
		return seq(base);
	});
	return seq(tlv(0xa0, ...subtrees));
}

function certificate({ subject, issuer, publicKey, signingKey, days, extensions }) {
	const spki = publicKey.export({ type: 'spki', format: 'der' });
	const now = Date.now();
	const serial = randomBytes(16);
	serial[0] &= 0x7f;
	const tbs = seq(
		explicit(0, integer(Buffer.from([2]))),
		integer(serial),
		seq(oid(OID.ecdsaSha256)),
		name(issuer),
		seq(time(new Date(now - DAY)), time(new Date(now + days * DAY))),
		name(subject),
		spki,
		explicit(3, seq(...extensions))
	);
	const signature = sign('sha256', tbs, signingKey);
	const der = seq(tbs, seq(oid(OID.ecdsaSha256)), bits(signature));
	return `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
}

const keyId = (key) => createHash('sha1').update(key.export({ type: 'spki', format: 'der' })).digest();
const newKey = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = (key) => key.export({ type: 'pkcs8', format: 'pem' });

// --- Gestion des fichiers ---------------------------------------------------

/** Adresses lues dans TLS_HOSTS (« 192.168.1.50, noscomptes.lan »), plus localhost. */
export function parseHosts(value) {
	const list = String(value ?? '')
		.split(/[\s,;]+/)
		.map((h) => h.trim().toLowerCase().replace(/^\[|\]$/g, ''))
		.filter(Boolean);
	for (const h of list)
		if (!isIP(h) && !/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/.test(h))
			throw new Error(`TLS_HOSTS : « ${h} » n'est ni une adresse IP ni un nom d'hôte`);
	return [...new Set([...list, 'localhost', '127.0.0.1'])];
}

/**
 * Crée ou renouvelle l'autorité et le certificat serveur si besoin.
 * Retourne { key, cert, ca, changed, caRenewed } (PEM).
 */
export function ensureCertificates(dir, hosts) {
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	const f = (n) => join(dir, n);
	const sorted = [...hosts].sort();
	const read = (n) => (existsSync(f(n)) ? readFileSync(f(n), 'utf8') : null);

	// Autorité : recréée seulement si absente, bientôt expirée ou si les adresses ont changé
	let caPem = read('ca.crt');
	let caKeyPem = read('ca.key');
	const meta = (() => { try { return JSON.parse(read('hosts.json') ?? 'null'); } catch { return null; } })();
	const caValid = caPem && caKeyPem && new X509Certificate(caPem).validToDate.getTime() - Date.now() > 365 * DAY;
	const sameHosts = JSON.stringify(meta) === JSON.stringify(sorted);
	let caRenewed = false;
	if (!caValid || !sameHosts) {
		const { publicKey, privateKey } = newKey();
		const id = keyId(publicKey);
		caPem = certificate({
			subject: 'Nos Comptes – autorité locale',
			issuer: 'Nos Comptes – autorité locale',
			publicKey,
			signingKey: privateKey,
			days: CA_DAYS,
			extensions: [
				ext(OID.basicConstraints, true, seq(bool(true), integer(Buffer.from([0])))),
				ext(OID.keyUsage, true, bits(Buffer.from([0x06]), 1)), // keyCertSign, cRLSign
				ext(OID.nameConstraints, true, constraints(sorted)),
				ext(OID.subjectKeyId, false, octets(id))
			]
		});
		caKeyPem = pem(privateKey);
		writeFileSync(f('ca.key'), caKeyPem, { mode: 0o600 });
		writeFileSync(f('ca.crt'), caPem);
		writeFileSync(f('hosts.json'), JSON.stringify(sorted));
		caRenewed = true;
	}

	// Certificat serveur : renouvelé 30 jours avant la fin, ou avec une nouvelle autorité
	let certPem = read('server.crt');
	let keyPem = read('server.key');
	const leafValid =
		!caRenewed && certPem && keyPem && new X509Certificate(certPem).validToDate.getTime() - Date.now() > RENEW_DAYS * DAY;
	let changed = false;
	if (!leafValid) {
		const caKey = createPrivateKey(caKeyPem);
		const caPub = new X509Certificate(caPem).publicKey;
		const { publicKey, privateKey } = newKey();
		certPem = certificate({
			subject: sorted.find((h) => !['localhost', '127.0.0.1'].includes(h)) ?? 'localhost',
			issuer: 'Nos Comptes – autorité locale',
			publicKey,
			signingKey: caKey,
			days: LEAF_DAYS,
			extensions: [
				ext(OID.basicConstraints, true, seq()),
				ext(OID.keyUsage, true, bits(Buffer.from([0x80]), 7)), // digitalSignature
				ext(OID.extKeyUsage, false, seq(oid(OID.serverAuth))),
				ext(OID.subjectAltName, false, seq(...sorted.map(generalName))),
				ext(OID.subjectKeyId, false, octets(keyId(publicKey))),
				ext(OID.authorityKeyId, false, seq(tlv(0x80, keyId(caPub))))
			]
		});
		keyPem = pem(privateKey);
		writeFileSync(f('server.key'), keyPem, { mode: 0o600 });
		writeFileSync(f('server.crt'), certPem);
		changed = true;
	}
	return { key: keyPem, cert: certPem, ca: caPem, changed, caRenewed };
}
