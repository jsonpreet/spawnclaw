import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  index,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  wallet_address: text('wallet_address').notNull().unique(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  package_type: text('package_type').default('starter'),
  has_paid: integer('has_paid').default(0),
  api_key: text('api_key'),
  blocked_at: timestamp('blocked_at', { withTimezone: true }),
  blocked_reason: text('blocked_reason'),
  balance: numeric('balance').default('0'),
});

export const instances = pgTable('instances', {
  id: uuid('id').primaryKey().defaultRandom(),
  user_id: uuid('user_id')
    .notNull()
    .references(() => users.id),
  activator: text('activator').default('general'),
  channel: text('channel').notNull(),
  channel_config: text('channel_config'),
  selected_models: text('selected_models').default('[]'),
  gateway_endpoint: text('gateway_endpoint'),
  container_id: text('container_id'),
  status: text('status').default('pending'),
  memory: text('memory').default('512m'),
  cpus: text('cpus').default('1'),
  // Provider tracking for multi-provider support
  provider_id: text('provider_id').default('docker-default'),
  server_ip: text('server_ip'),
  provider_instance_id: text('provider_instance_id'),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => [
  index('instances_user_id_idx').on(table.user_id),
  index('instances_status_idx').on(table.status),
  index('instances_provider_id_idx').on(table.provider_id),
]);

export const instancesChannels = pgTable('instances_channels', {
  id: uuid('id').primaryKey().defaultRandom(),
  instance_id: uuid('instance_id')
    .notNull()
    .references(() => instances.id, { onDelete: 'cascade' }),
  channel_type: text('channel_type').notNull(),
  token: text('token'),
  allowlist: text('allowlist'),
});

export const deposits = pgTable('deposits', {
  id: uuid('id').primaryKey().defaultRandom(),
  user_id: uuid('user_id')
    .notNull()
    .references(() => users.id),
  chain: text('chain').notNull(),
  tx_hash: text('tx_hash').notNull().unique(),
  from_address: text('from_address').notNull(),
  amount: numeric('amount').notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => [
  index('deposits_user_id_idx').on(table.user_id),
  index('deposits_from_address_idx').on(table.from_address),
]);

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  user_id: uuid('user_id')
    .notNull()
    .references(() => users.id),
  amount: numeric('amount').notNull(),
  currency: text('currency').notNull(),
  status: text('status').notNull(),
  external_id: text('external_id'),
  package_type: text('package_type'),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => [
  index('payments_user_id_idx').on(table.user_id),
  index('payments_status_idx').on(table.status),
]);

export const providers = pgTable('providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull().default('docker'),
  url: text('url').notNull(),
  secret: text('secret').notNull(),
  region: text('region').default('default'),
  max_instances: integer('max_instances').default(50),
  priority: integer('priority').default(5),
  cost_per_hour: numeric('cost_per_hour').default('0.01'),
  enabled: integer('enabled').default(1),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});
