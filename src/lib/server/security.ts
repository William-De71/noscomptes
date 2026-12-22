// Deux protections, appliquées à chaque requête par hooks.server.ts :
//  1. Filtre réseau : seules les adresses des réseaux autorisés (réseau local
//     par défaut) sont servies ; tout le reste reçoit une 403.
//  2. Mot de passe unique (APP_PASSWORD), retenu par un cookie signé.
import { BlockList, isIPv4, isIPv6 } from 'node:net';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { ALLOWED_NETWORKS, APP_PASSWORD, SESSION_SECRET } from '$app/env/private';
import { db } from './db';
import { settings } from './db/schema';

// --- 1. Filtre réseau -------------------------------------------------------

/** Réseaux privés (RFC 1918, boucle locale, IPv6 local). */
const DEFAULT_NETWORKS =
	'127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1/128,fc00::/7,fe80::/10';

function buildAllowList(spec: string) {
	const list = new BlockList();
	for (const raw of spec.split(',')) {
		const entry = raw.trim();
		if (!entry) continue;
		const [address, prefixText] = entry.split('/');
		const type = isIPv6(address) ? 'ipv6' : isIPv4(address) ? 'ipv4' : null;
		if (!type) throw new Error(`ALLOWED_NETWORKS : adresse invalide « ${entry} »`);
		const prefix = prefixText === undefined ? (type === 'ipv4' ? 32 : 128) : Number(prefixText);
		list.addSubnet(address, prefix, type);
	}
	return list;
}

const allowList = buildAllowList(ALLOWED_NETWORKS || DEFAULT_NETWORKS);

export function isAllowedAddress(address: string): boolean {
	// IPv4 vue à travers une socket IPv6 : « ::ffff:192.168.1.20 »
	const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
	const ip = mapped ? mapped[1] : address.replace(/%.*$/, '');
	if (isIPv4(ip)) return allowList.check(ip, 'ipv4');
	if (isIPv6(ip)) return allowList.check(ip, 'ipv6');
	return false;
}

// --- 2. Mot de passe --------------------------------------------------------

export const SESSION_COOKIE = 'noscomptes_session';
export const SESSION_DAYS = 30;

export const authEnabled = () => Boolean(APP_PASSWORD);

/** Secret de signature des cookies, créé une fois et gardé en base. */
function sessionSecret(): string {
	if (SESSION_SECRET) return SESSION_SECRET;
	const row = db.select().from(settings).where(eq(settings.key, 'session_secret')).get();
	if (row) return row.value;
	const value = randomBytes(32).toString('hex');
	db.insert(settings).values({ key: 'session_secret', value }).run();
	return value;
}

// Le mot de passe entre dans la clé : le changer déconnecte toutes les sessions.
const signingKey = () => `${sessionSecret()}:${APP_PASSWORD ?? ''}`;

const sign = (payload: string) =>
	createHmac('sha256', signingKey()).update(payload).digest('base64url');

function safeEqual(a: string, b: string) {
	const ha = createHash('sha256').update(a).digest();
	const hb = createHash('sha256').update(b).digest();
	return timingSafeEqual(ha, hb);
}

export const checkPassword = (candidate: string) =>
	authEnabled() && safeEqual(candidate, APP_PASSWORD!);

export function createSessionToken() {
	const expires = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
	return `${expires}.${sign(String(expires))}`;
}

export function isValidSession(token: string | undefined) {
	if (!token) return false;
	const [expires, signature] = token.split('.');
	if (!expires || !signature) return false;
	if (!safeEqual(signature, sign(expires))) return false;
	return Number(expires) > Date.now();
}

// --- Limitation des essais de connexion (par adresse) -----------------------

const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

/** Renvoie le nombre de secondes d'attente si l'adresse est bloquée, sinon 0. */
export function loginBlockedFor(address: string) {
	const entry = attempts.get(address);
	if (!entry || entry.until < Date.now()) return 0;
	return entry.count >= MAX_ATTEMPTS ? Math.ceil((entry.until - Date.now()) / 1000) : 0;
}

export function recordFailedLogin(address: string) {
	const now = Date.now();
	const entry = attempts.get(address);
	if (!entry || entry.until < now) attempts.set(address, { count: 1, until: now + WINDOW_MS });
	else entry.count += 1;
}

export const clearFailedLogins = (address: string) => attempts.delete(address);
