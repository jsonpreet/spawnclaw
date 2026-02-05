/**
 * @deprecated This file is deprecated. The control-plane now uses PostgreSQL via Drizzle ORM.
 *
 * For database setup:
 * 1. Create a PostgreSQL database
 * 2. Set DATABASE_URL in your .env file
 * 3. Run the migrations from supabase/migrations/
 *
 * Or use Drizzle Kit:
 *   npx drizzle-kit push
 *
 * See control-plane/README.md for more information.
 */

console.log('');
console.log('===============================================');
console.log('  DEPRECATED: init-db.js is no longer used');
console.log('===============================================');
console.log('');
console.log('The control-plane now uses PostgreSQL via Drizzle ORM.');
console.log('');
console.log('To set up your database:');
console.log('');
console.log('1. Create a PostgreSQL database (Supabase, Neon, or local)');
console.log('2. Set DATABASE_URL in your .env file');
console.log('3. Run migrations:');
console.log('   psql $DATABASE_URL < ../supabase/migrations/20250205000000_initial_schema.sql');
console.log('   psql $DATABASE_URL < ../supabase/migrations/20250205120000_deposits_balance.sql');
console.log('   psql $DATABASE_URL < ../supabase/migrations/20250206000000_add_provider_columns.sql');
console.log('');
console.log('Or use Drizzle Kit:');
console.log('   npx drizzle-kit push');
console.log('');
console.log('See control-plane/README.md for more information.');
console.log('');

process.exit(0);
