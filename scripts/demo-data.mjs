// Remplit une base Nos Comptes avec un foyer fictif (« Alex et Sam ») : un an
// d'opérations, budgets, échéances, livrets, épargne salariale et objectifs.
// Sert aux captures d'écran du README et à essayer l'application.
//
//   DATABASE_PATH=data/demo.db PORT=3010 node server.js   # crée la base, puis Ctrl+C
//   node scripts/demo-data.mjs data/demo.db
//   DATABASE_PATH=data/demo.db PORT=3010 node server.js   # http://localhost:3010
//
// Toutes les données sont inventées. Le script refuse une base qui contient déjà
// des comptes.
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

const file = process.argv[2];
if (!file) {
	console.error('Usage : node scripts/demo-data.mjs <base.db>');
	process.exit(1);
}
const db = new Database(file);
if (db.prepare('select count(*) n from accounts').get().n > 0) {
	console.error('Cette base contient déjà des comptes : utilise une base neuve.');
	process.exit(1);
}

// Hasard reproductible : les mêmes données à chaque fois
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const between = (min, max) => Math.round((min + rand() * (max - min)) * 100); // euros → centimes
const pick = (list) => list[Math.floor(rand() * list.length)];

const pad = (n) => String(n).padStart(2, '0');
const today = new Date();
const todayISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const end = todayISO;
// Douze mois, du même mois l'an dernier (exclu) à ce mois-ci
const months = Array.from({ length: 12 }, (_, i) => {
	const d = new Date(today.getFullYear(), today.getMonth() - 11 + i, 1);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
});
const start = `${months[0]}-01`;
const dayBefore = (() => {
	const d = new Date(`${start}T12:00:00`);
	d.setDate(d.getDate() - 1);
	return d.toISOString().slice(0, 10);
})();
const lastDay = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate();
const date = (m, day) => `${m}-${pad(Math.min(day, lastDay(m)))}`;

const cat = Object.fromEntries(db.prepare('select id, name from categories').all().map((c) => [c.name, c.id]));
const need = (name) => {
	if (!cat[name]) throw new Error(`Catégorie par défaut introuvable : ${name}`);
	return cat[name];
};

const insertAccount = db.prepare(`insert into accounts (name, type, owner, institution, initial_balance, initial_date, in_budget, interest_rate, ceiling, unlock_date, low_balance, color, sort_order)
	values (@name, @type, @owner, @institution, @initial, @date, @inBudget, @rate, @ceiling, @unlock, @low, @color, @sort)`);
const insertTx = db.prepare(`insert into transactions (account_id, date, amount, category_id, label, transfer_id, recurring_id)
	values (?, ?, ?, ?, ?, ?, ?)`);
const insertRecurring = db.prepare(`insert into recurring (name, kind, category_id, account_id, to_account_id, amount, day_of_month, frequency, start_month)
	values (?, ?, ?, ?, ?, ?, ?, 'mensuel', ?)`);

db.transaction(() => {
	const account = (a) =>
		insertAccount.run({ owner: '', institution: '', inBudget: 0, rate: null, ceiling: null, unlock: null, low: null, sort: 0, date: dayBefore, ...a }).lastInsertRowid;
	const joint = account({ name: 'Compte joint', type: 'joint', owner: 'Commun', institution: 'Banque du quartier', initial: 184000, inBudget: 1, low: 30000, color: '#6366f1', sort: 1 });
	const livretA = account({ name: 'Livret A', type: 'livret', owner: 'Alex', institution: 'Banque du quartier', initial: 620000, rate: 170, ceiling: 2295000, color: '#10b981', sort: 2 });
	const ldds = account({ name: 'LDDS', type: 'livret', owner: 'Sam', institution: 'Banque en ligne', initial: 340000, rate: 170, ceiling: 1200000, color: '#14b8a6', sort: 3 });
	const pee = account({ name: 'PEE', type: 'epargne_salariale', owner: 'Alex', institution: 'Gestionnaire du PEE', initial: 850000, unlock: `${today.getFullYear() + 2}-04-01`, color: '#f59e0b', sort: 4 });

	const tx = (acc, d, amount, category, label, recurringId = null) => {
		if (d <= end) insertTx.run(acc, d, amount, category ? need(category) : null, label, null, recurringId);
	};
	const transfer = (from, to, d, amount, label, recurringId = null) => {
		if (d > end) return;
		const id = randomUUID();
		insertTx.run(from, d, -amount, null, label, id, recurringId);
		insertTx.run(to, d, amount, null, label, id, null);
	};

	// Échéances mensuelles (et leur paiement chaque mois)
	const recurring = [
		{ name: 'Versement Alex', kind: 'revenu', cat: 'Salaires', amount: 175000, day: 27, label: 'VIR ALEX COMPTE COMMUN' },
		{ name: 'Versement Sam', kind: 'revenu', cat: 'Salaires', amount: 155000, day: 28, label: 'VIR SAM COMPTE COMMUN' },
		{ name: 'Loyer', kind: 'depense', cat: 'Loyer', amount: 95000, day: 5, label: 'PRLV AGENCE IMMOBILIERE' },
		{ name: 'Crédit auto', kind: 'depense', cat: 'Crédit auto', amount: 24500, day: 6, label: 'ECHEANCE PRET AUTO' },
		{ name: 'Assurances', kind: 'depense', cat: 'Assurances', amount: 7200, day: 8, label: 'PRLV MUTUELLE ASSURANCES' },
		{ name: 'Électricité', kind: 'depense', cat: 'Électricité', amount: 8500, day: 10, label: 'PRLV ENERGIE PLUS' },
		{ name: 'Internet', kind: 'depense', cat: 'Internet', amount: 3499, day: 12, label: 'PRLV FIBRE MAISON' },
		{ name: 'Téléphones', kind: 'depense', cat: 'Téléphonie mobile', amount: 3198, day: 15, label: 'PRLV FORFAITS MOBILES' },
		{ name: 'Abonnements', kind: 'depense', cat: 'Abonnements', amount: 1799, day: 20, label: 'PRLV STREAMING' }
	];
	for (const r of recurring) {
		const id = insertRecurring.run(r.name, r.kind, need(r.cat), joint, null, r.amount, r.day, months[0]).lastInsertRowid;
		for (const m of months) tx(joint, date(m, r.day), r.kind === 'revenu' ? r.amount : -r.amount, r.cat, r.label, id);
	}
	const toLivret = insertRecurring.run('Épargne Livret A', 'virement', null, joint, livretA, 30000, 2, months[0]).lastInsertRowid;
	const toLdds = insertRecurring.run('Épargne LDDS', 'virement', null, joint, ldds, 10000, 2, months[0]).lastInsertRowid;
	for (const m of months) {
		transfer(joint, livretA, date(m, 2), 30000, 'VIR EPARGNE LIVRET A', toLivret);
		transfer(joint, ldds, date(m, 2), 10000, 'VIR EPARGNE LDDS', toLdds);
	}

	// Dépenses courantes
	const shops = {
		'Courses alimentaires': [['CB SUPERMARCHE DU CENTRE', 45, 140], ['CB MARCHE BIO', 20, 60], ['CB BOULANGERIE', 5, 15]],
		Carburant: [['CB STATION SERVICE', 50, 75]],
		'Sorties et restaurants': [['CB BRASSERIE DU PORT', 30, 75], ['CB PIZZERIA', 20, 45], ['CB CINEMA', 15, 25]],
		'Culture et loisirs': [['CB LIBRAIRIE', 12, 40], ['CB CLUB DE SPORT', 25, 35]],
		'Hygiène et entretien': [['CB DROGUERIE', 10, 35]],
		Santé: [['CB PHARMACIE', 8, 35], ['CB CABINET MEDICAL', 30, 30]],
		'Vêtements et chaussures': [['CB BOUTIQUE MODE', 30, 90]],
		Divers: [['CB BAZAR', 8, 30]]
	};
	const perMonth = { 'Courses alimentaires': 10, Carburant: 3, 'Sorties et restaurants': 3, 'Culture et loisirs': 2, 'Hygiène et entretien': 2, Santé: 1, 'Vêtements et chaussures': 1, Divers: 2 };
	months.forEach((m, i) => {
		for (const [category, count] of Object.entries(perMonth)) {
			// Décembre un peu plus chargé, été plus de sorties
			const extra = (i === 11 && category === 'Sorties et restaurants' ? 3 : 0) + (rand() < 0.3 ? 1 : 0);
			for (let k = 0; k < count + extra; k++) {
				const [label, min, max] = pick(shops[category]);
				tx(joint, date(m, 1 + Math.floor(rand() * 28)), -between(min, max), category, label);
			}
		}
		if (rand() < 0.6) tx(joint, date(m, 18), between(10, 45), 'Remboursements santé', 'VIR ASSURANCE MALADIE');
		if (Number(m.slice(5)) % 3 === 0) tx(joint, date(m, 9), -between(25, 35), 'Coiffeur et beauté', 'CB SALON DE COIFFURE');
	});

	// Événements de l'année
	const m = (n) => months[n];
	tx(joint, date(m(1), 14), -between(60, 90), 'Cadeaux', 'CB FLEURISTE');
	tx(joint, date(m(3), 22), -between(380, 420), 'Entretien véhicules', 'CB GARAGE DU CENTRE');
	tx(joint, date(m(4), 11), -between(240, 300), 'Maison et équipement', 'CB MAGASIN DE BRICOLAGE');
	tx(joint, date(m(6), 3), -between(650, 700), 'Vacances et week-ends', 'CB LOCATION VACANCES');
	tx(joint, date(m(6), 20), -between(180, 240), 'Vacances et week-ends', 'CB RESTAURANT BORD DE MER');
	tx(joint, date(m(7), 8), -between(90, 130), 'Parking et péages', 'CB AUTOROUTE');
	tx(joint, date(m(8), 6), -between(150, 220), 'Éducation et formation', 'CB FOURNITURES SCOLAIRES');
	tx(joint, date(m(9), 15), -between(380, 420), 'Impôts et taxes', 'PRLV TAXE FONCIERE');
	tx(joint, date(m(10), 4), -between(500, 600), 'High-tech', 'CB INFORMATIQUE');
	tx(joint, date(m(11), 12), -between(180, 230), 'Cadeaux', 'CB MAGASIN DE JOUETS');
	tx(joint, date(m(11), 16), -between(90, 140), 'Cadeaux', 'CB LIBRAIRIE');
	transfer(livretA, joint, date(m(6), 1), 80000, 'VIR LIVRET A VACANCES');

	// Livrets : intérêts de l'an passé en janvier
	tx(livretA, date(m(0), 1), 10540, 'Intérêts', 'INTERETS ANNUELS');
	tx(ldds, date(m(0), 1), 5780, 'Intérêts', 'INTERETS ANNUELS');

	// Épargne salariale : intéressement, abondement et valorisations
	tx(pee, date(m(3), 25), 120000, 'Intéressement', 'INTERESSEMENT');
	tx(pee, date(m(3), 25), 30000, 'Abondement employeur', 'ABONDEMENT');
	const valuation = db.prepare('insert into valuations (account_id, date, value) values (?, ?, ?)');
	for (const [n, v] of [[2, 905000], [5, 1078000], [8, 1121000], [11, 1164000]]) {
		const d = date(m(n), n === 11 ? Math.min(15, today.getDate()) : lastDay(m(n)));
		if (d <= end) valuation.run(pee, d, v);
	}

	// Budgets prévus par défaut, et deux mois particuliers
	const budget = db.prepare('update categories set default_budget = ? where id = ?');
	for (const [name, amount] of Object.entries({
		'Courses alimentaires': 65000, Carburant: 20000, 'Sorties et restaurants': 15000, 'Culture et loisirs': 8000,
		'Hygiène et entretien': 4000, Santé: 5000, 'Vêtements et chaussures': 6000, Divers: 4000, Cadeaux: 3000, 'Coiffeur et beauté': 1500
	}))
		budget.run(amount, need(name));
	const override = db.prepare('insert into budgets (month, category_id, amount) values (?, ?, ?)');
	override.run(m(6), need('Vacances et week-ends'), 120000);
	override.run(m(11), need('Cadeaux'), 35000);

	// Règles d'import
	const rule = db.prepare('insert into rules (pattern, category_id) values (?, ?)');
	for (const [p, c] of [['SUPERMARCHE', 'Courses alimentaires'], ['STATION SERVICE', 'Carburant'], ['PHARMACIE', 'Santé'], ['ENERGIE PLUS', 'Électricité']]) rule.run(p, need(c));

	// Objectifs : créés en début d'année ; les versements mensuels sont rattrapés
	// par l'application au premier affichage
	const goal = db.prepare('insert into goals (name, account_id, target, target_date, monthly, icon, color, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)');
	const move = db.prepare('insert into goal_moves (goal_id, date, amount, note) values (?, ?, ?, ?)');
	const created = `${m(1)}-01 09:00:00`;
	const next = today.getFullYear() + 1;
	const g1 = goal.run('Épargne de précaution', livretA, 600000, null, 0, 'umbrella', '#10b981', created).lastInsertRowid;
	move.run(g1, `${m(1)}-01`, 450000, 'Déjà mis de côté');
	goal.run('Vacances d’été', livretA, 250000, `${next}-07-01`, 15000, 'sun', '#0ea5e9', created);
	const g3 = goal.run('Nouvelle voiture', ldds, 900000, `${next + 1}-06-30`, 20000, 'car', '#f97316', created).lastInsertRowid;
	move.run(g3, `${m(1)}-01`, 150000, 'Déjà mis de côté');
})();

const n = db.prepare('select count(*) n from transactions').get().n;
console.log(`Données de démonstration ajoutées : 4 comptes, ${n} opérations.`);
