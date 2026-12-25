// Comparaison des versions et étiquettes d'image (mise à jour de l'application).

const parse = (v: string) => {
	const [main, pre = ''] = v.trim().replace(/^v/i, '').split('-', 2);
	return { nums: main.split('.').map((n) => parseInt(n, 10) || 0), pre };
};

/** « 1.10.0 » est plus récente que « 1.9.3 », et « 2.0.0 » que « 2.0.0-rc1 ». */
export function isNewer(candidate: string, current: string) {
	const a = parse(candidate);
	const b = parse(current);
	for (let i = 0; i < Math.max(a.nums.length, b.nums.length); i++) {
		const diff = (a.nums[i] ?? 0) - (b.nums[i] ?? 0);
		if (diff) return diff > 0;
	}
	if (!a.pre || !b.pre) return !a.pre && !!b.pre;
	return a.pre > b.pre;
}

export type ImageKind = 'local' | 'figee' | 'suivie';

/**
 * L'image peut-elle recevoir cette version en étant téléchargée à nouveau ?
 * - local : construite sur le serveur, rien à télécharger ;
 * - figee : l'étiquette (1.0.0, ou 1 quand sort la 2.0.0) ne mène pas à cette version ;
 * - suivie : latest, main, 1, 1.2…
 */
export function imageKind(image: string | undefined, version?: string): ImageKind {
	if (!image?.includes('/')) return 'local';
	if (image.includes('@')) return 'figee';
	const tag = /:([^/:]+)$/.exec(image)?.[1] ?? 'latest';
	if (!/^v?\d+(\.\d+)*(-|$)/.test(tag)) return 'suivie';
	const wanted = tag.replace(/^v/, '');
	if (/^\d+\.\d+\.\d+/.test(wanted)) return 'figee';
	return !version || version.startsWith(`${wanted}.`) ? 'suivie' : 'figee';
}
