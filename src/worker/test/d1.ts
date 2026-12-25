import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/**
 * A small stand-in for D1 over Node's built-in SQLite, for API tests.
 * It covers only what src/worker/db.ts uses: prepare, bind, all, first and
 * batch. It also records every SQL string, so a test can check that request
 * values never end up inside the SQL text.
 */
class Statement {
  values: SQLInputValue[] = [];
  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string,
  ) {}
  bind(...values: unknown[]) {
    this.values = values as SQLInputValue[];
    return this;
  }
  run() {
    this.db.prepare(this.sql).run(...this.values);
    return { results: [] as unknown[] };
  }
  async all<T>() {
    return this.allSync<T>();
  }
  allSync<T>() {
    const stmt = this.db.prepare(this.sql);
    if (/^\s*(SELECT|WITH)/i.test(this.sql)) return { results: stmt.all(...this.values) as T[], meta: { last_row_id: 0 } };
    const { lastInsertRowid } = stmt.run(...this.values);
    return { results: [] as T[], meta: { last_row_id: Number(lastInsertRowid) } };
  }
  async first<T>() {
    return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null;
  }
}

export class TestD1 {
  readonly db = new DatabaseSync(':memory:');
  readonly log: string[] = [];

  constructor(migrations: string[]) {
    for (const file of migrations) this.apply(file);
  }

  apply(migration: string) {
    this.db.exec(readFileSync(new URL(`../../../migrations/${migration}`, import.meta.url), 'utf8'));
  }

  prepare(sql: string) {
    this.log.push(sql);
    return new Statement(this.db, sql);
  }

  async batch(statements: Statement[]) {
    this.db.exec('BEGIN');
    try {
      const out = statements.map((s) => s.allSync());
      this.db.exec('COMMIT');
      return out;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  asD1(): D1Database {
    return this as unknown as D1Database;
  }
}
