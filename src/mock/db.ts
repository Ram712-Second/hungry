import { buildSeed, type Seed } from "./seed";

/**
 * In-memory demo database. Services read and write this object; the pages never
 * touch it directly. Replaced by Supabase later — only the services change.
 */
export let db: Seed = buildSeed();

/** Restores every dummy value to its starting state (used by the demo menu). */
export function resetDb(): void {
  db = buildSeed();
}
