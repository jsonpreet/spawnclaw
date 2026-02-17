import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  index,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  wallet_address: text("wallet_address").notNull().unique(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  package_type: text("package_type").default("starter"),
  has_paid: integer("has_paid").default(0),
  api_key: text("api_key"),
  blocked_at: timestamp("blocked_at", { withTimezone: true }),
  blocked_reason: text("blocked_reason"),
  balance: numeric("balance").default("0"),
  credits: numeric("credits").default("0"),
  last_free_credit_at: timestamp("last_free_credit_at", { withTimezone: true }),
});

export const instances = pgTable(
  "instances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    activator: text("activator").default("general"),
    name: text("name"),
    channel: text("channel").notNull(),
    channel_config: text("channel_config"),
    selected_models: text("selected_models").default("[]"),
    gateway_endpoint: text("gateway_endpoint"),
    gateway_token: text("gateway_token"),
    container_id: text("container_id"),
    status: text("status").default("pending"),
    memory: text("memory").default("512m"),
    cpus: text("cpus").default("1"),
    // Provider tracking for multi-provider support
    provider_id: text("provider_id").default("docker-default"),
    server_ip: text("server_ip"),
    provider_instance_id: text("provider_instance_id"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("instances_user_id_idx").on(table.user_id),
    index("instances_status_idx").on(table.status),
    index("instances_provider_id_idx").on(table.provider_id),
  ],
);

export const instancesChannels = pgTable("instances_channels", {
  id: uuid("id").primaryKey().defaultRandom(),
  instance_id: uuid("instance_id")
    .notNull()
    .references(() => instances.id, { onDelete: "cascade" }),
  channel_type: text("channel_type").notNull(),
  token: text("token"),
  allowlist: text("allowlist"),
});

export const deposits = pgTable(
  "deposits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    chain: text("chain").notNull(),
    tx_hash: text("tx_hash").notNull().unique(),
    from_address: text("from_address").notNull(),
    amount: numeric("amount").notNull(),
    description: text("description").default(""),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("deposits_user_id_idx").on(table.user_id),
    index("deposits_from_address_idx").on(table.from_address),
  ],
);

export const userWallets = pgTable(
  "user_wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id)
      .unique(),
    address: text("address").notNull(),
    encrypted_mnemonic: text("encrypted_mnemonic").notNull(),
    encryption_iv: text("encryption_iv").notNull(),
    chain: text("chain").notNull().default("base"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("user_wallets_user_id_idx").on(table.user_id),
    index("user_wallets_address_idx").on(table.address),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    amount: numeric("amount").notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull(),
    external_id: text("external_id"),
    package_type: text("package_type"),
    // x402 payment tracking
    x402_payment_id: text("x402_payment_id"),
    facilitator: text("facilitator"),
    network: text("network"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("payments_user_id_idx").on(table.user_id),
    index("payments_status_idx").on(table.status),
  ],
);

export const providers = pgTable("providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().default("docker"),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  region: text("region").default("default"),
  max_instances: integer("max_instances").default(50),
  priority: integer("priority").default(5),
  cost_per_hour: numeric("cost_per_hour").default("0.01"),
  enabled: integer("enabled").default(1),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// AI Provider configurations (admin-managed)
export const aiProviders = pgTable("ai_providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  api_key: text("api_key").default(""),
  enabled: integer("enabled").default(0),
  models: text("models").default("[]"),
  icon: text("icon").default(""),
  description: text("description").default(""),
  config: text("config").default("{}"),
  priority: integer("priority").default(5),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// Channel configurations (admin-managed)
export const channels = pgTable("channels", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  enabled: integer("enabled").default(0),
  icon: text("icon").default(""),
  description: text("description").default(""),
  config_schema: text("config_schema").default("[]"),
  global_config: text("global_config").default("{}"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// Instance packages (admin-defined pricing tiers shown on frontend)
export const instancePackages = pgTable("instance_packages", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  badge: text("badge").default(""),
  price_usd: numeric("price_usd").notNull(),
  credits: numeric("credits").default("5"),
  subtitle: text("subtitle").default(""),
  features: text("features").default("[]"),
  button_text: text("button_text").default("Spawn Instance"),
  is_featured: integer("is_featured").default(0),
  enabled: integer("enabled").default(1),
  sort_order: integer("sort_order").default(0),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// Credit packages (admin-defined pricing)
export const creditPackages = pgTable("credit_packages", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  price_usd: numeric("price_usd").notNull(),
  credits: numeric("credits").notNull(),
  description: text("description").default(""),
  enabled: integer("enabled").default(1),
  sort_order: integer("sort_order").default(0),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

// Credit transaction ledger
export const creditTransactions = pgTable(
  "credit_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    type: text("type").notNull(),
    amount: numeric("amount").notNull(),
    description: text("description").default(""),
    reference_id: text("reference_id"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [index("credit_tx_user_id_idx").on(table.user_id)],
);

// OpenRouter provisioned keys (per-instance)
export const openrouterKeys = pgTable(
  "openrouter_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    instance_id: uuid("instance_id").references(() => instances.id),
    key_hash: text("key_hash").notNull().unique(),
    key_name: text("key_name").notNull(),
    limit_usd: numeric("limit_usd"),
    usage_usd: numeric("usage_usd").default("0"),
    last_synced_at: timestamp("last_synced_at", { withTimezone: true }),
    status: text("status").default("active"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("or_keys_user_id_idx").on(table.user_id),
    index("or_keys_instance_id_idx").on(table.instance_id),
    index("or_keys_status_idx").on(table.status),
  ],
);

// AI usage records (per-sync usage log)
export const aiUsageRecords = pgTable(
  "ai_usage_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    instance_id: uuid("instance_id").references(() => instances.id),
    openrouter_key_hash: text("openrouter_key_hash"),
    cost_usd: numeric("cost_usd").notNull(),
    credits_deducted: numeric("credits_deducted").notNull(),
    description: text("description").default(""),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("ai_usage_user_id_idx").on(table.user_id),
    index("ai_usage_instance_id_idx").on(table.instance_id),
    index("ai_usage_created_at_idx").on(table.created_at),
  ],
);

// Coupons
export const coupons = pgTable("coupons", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  type: text("type").notNull(),
  value: numeric("value").notNull(),
  applies_to: text("applies_to").notNull().default("both"),
  max_uses: integer("max_uses"),
  used_count: integer("used_count").default(0),
  min_purchase: numeric("min_purchase").default("0"),
  valid_from: timestamp("valid_from", { withTimezone: true }).defaultNow(),
  valid_until: timestamp("valid_until", { withTimezone: true }),
  enabled: integer("enabled").default(1),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

// Coupon redemptions
export const couponRedemptions = pgTable(
  "coupon_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    coupon_id: uuid("coupon_id")
      .notNull()
      .references(() => coupons.id),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id),
    amount_saved: numeric("amount_saved").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("coupon_redemptions_user_id_idx").on(table.user_id),
    index("coupon_redemptions_coupon_id_idx").on(table.coupon_id),
  ],
);
