import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const profile = sqliteTable('profile', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  bio: text('bio').notNull(),
  avatar: text('avatar')
});
export const notes = sqliteTable('notes', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  tone: text('tone').notNull(),
  created_at: text('created_at').notNull()
});
export const photoAlbums = sqliteTable('albums', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  created_at: text('created_at').notNull()
});
export const images = sqliteTable('images', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  mime: text('mime').notNull(),
  caption: text('caption').notNull(),
  album_id: text('album_id').references(() => photoAlbums.id),
  created_at: text('created_at').notNull()
});
export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  body: text('body').notNull(),
  created_at: text('created_at').notNull()
});
