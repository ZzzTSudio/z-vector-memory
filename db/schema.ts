import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  longtext,
  tinyint,
  int,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";

/**
 * Agent Memory Table
 * Stores the ID mapping between Qdrant vectors and full content
 * Also tracks memory scoring and categorization
 */
export const agentMemories = mysqlTable(
  "agent_memories",
  {
    id: serial("id").primaryKey(),
    agentId: varchar("agent_id", { length: 64 }).notNull(),
    coreContent: text("core_content").notNull(),
    fullContent: longtext("full_content").notNull(),
    memoryCat: mysqlEnum("memory_cat", ["deep", "middle", "shallow"])
      .notNull()
      .default("shallow"),
    memoryCoef: tinyint("memory_coef", { unsigned: true })
      .notNull()
      .default(50),
    qdrantId: varchar("qdrant_id", { length: 64 }),
    recallCount: int("recall_count", { unsigned: true })
      .notNull()
      .default(0),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    index("idx_agent_cat").on(table.agentId, table.memoryCat),
    index("idx_agent_coef").on(table.agentId, table.memoryCoef),
    index("idx_qdrant").on(table.qdrantId),
  ]
);

/**
 * Memory Evolution Log
 * Tracks memory merge operations and score changes
 */
export const memoryEvolutionLog = mysqlTable(
  "memory_evolution_log",
  {
    id: serial("id").primaryKey(),
    memoryId: int("memory_id", { unsigned: true }).notNull(),
    operation: mysqlEnum("operation", [
      "recall_boost",
      "merge_update",
      "cat_upgrade",
      "cat_downgrade",
      "create",
    ]).notNull(),
    oldCoef: tinyint("old_coef", { unsigned: true }),
    newCoef: tinyint("new_coef", { unsigned: true }),
    oldCat: varchar("old_cat", { length: 16 }),
    newCat: varchar("new_cat", { length: 16 }),
    details: text("details"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [index("idx_memory_id").on(table.memoryId)]
);
