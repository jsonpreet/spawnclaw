import { config } from 'dotenv';
import { existsSync } from 'fs';
import { defineConfig } from 'drizzle-kit';

config({ path: existsSync('.env.local') ? '.env.local' : '.env' });

export default defineConfig({
  dialect: 'postgresql',
  schema: './schema.js',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
