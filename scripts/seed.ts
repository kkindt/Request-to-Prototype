// Writes migrations/0002_seed.sql. Run with: npm run seed
import { writeFileSync } from 'node:fs';
import { generate, toSql } from './seed-data.ts';

const data = generate();
const url = new URL('../migrations/0002_seed.sql', import.meta.url);
writeFileSync(url, toSql(data));
console.log(`Wrote ${data.deliveries.length} deliveries for ${data.vendors.length} vendors to migrations/0002_seed.sql`);
