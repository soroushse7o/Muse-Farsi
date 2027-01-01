import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Versioned document store: one row per entity, `data` is validated JSON
// (see entity schemas in actions.ts). This keeps export/import and future
// data-model migrations simple and portable to another user's Muse.
export const docs = sqliteTable("docs", {
  id: text("id").primaryKey(),
  collection: text("collection").notNull(),
  data: text("data").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
