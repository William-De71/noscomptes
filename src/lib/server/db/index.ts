import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DATABASE_PATH, MIGRATIONS_DIR } from '$app/env/private';
import * as schema from './schema';
import { seedIfEmpty } from './seed';

export const dbPath = resolve(DATABASE_PATH);
mkdirSync(dirname(dbPath), { recursive: true });

export const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');

export const db = drizzle(sqlite, { schema });

let ready = false;

/** Applique les migrations puis insère les catégories de départ. Appelé au démarrage. */
export function initDatabase() {
	if (ready) return;
	migrate(db, { migrationsFolder: resolve(MIGRATIONS_DIR) });
	seedIfEmpty(db);
	ready = true;
	console.log(`[noscomptes] base de données prête : ${dbPath}`);
}

export type DB = typeof db;
