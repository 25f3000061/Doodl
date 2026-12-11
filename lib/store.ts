import "server-only";
import { Redis } from "@upstash/redis";

/** A shared game as stored. The thumbnail (the original doodle) is kept under its own key. */
export interface SavedGame {
  id: string;
  html: string;
  title: string;
  createdAt: string;
  promptVersion: string;
}

export interface NewGame extends SavedGame {
  /** Raw base64 PNG of the doodle. */
  thumbnailPng: string;
}

export interface GallerySummary {
  id: string;
  title: string;
  createdAt: string;
}

export interface GameStore {
  saveGame(game: NewGame): Promise<void>;
  getGame(id: string): Promise<SavedGame | null>;
  getThumbnail(id: string): Promise<string | null>;
  listRecent(limit: number): Promise<GallerySummary[]>;
}

const RECENT_KEY = "games:recent";
const RECENT_KEEP = 200;
const gameKey = (id: string) => `game:${id}`;
const thumbKey = (id: string) => `thumb:${id}`;

class RedisStore implements GameStore {
  constructor(private redis: Redis) {}

  async saveGame({ thumbnailPng, ...game }: NewGame) {
    await this.redis
      .pipeline()
      .set(gameKey(game.id), game)
      .set(thumbKey(game.id), thumbnailPng)
      .lpush(RECENT_KEY, game.id)
      .ltrim(RECENT_KEY, 0, RECENT_KEEP - 1)
      .exec();
  }

  async getGame(id: string) {
    return (await this.redis.get<SavedGame>(gameKey(id))) ?? null;
  }

  async getThumbnail(id: string) {
    return (await this.redis.get<string>(thumbKey(id))) ?? null;
  }

  async listRecent(limit: number) {
    const ids = await this.redis.lrange<string>(RECENT_KEY, 0, limit - 1);
    if (ids.length === 0) return [];
    const games = await this.redis.mget<(SavedGame | null)[]>(...ids.map(gameKey));
    return games
      .filter((g): g is SavedGame => g !== null)
      .map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  }
}

/** Local fallback when Upstash is not configured. Lost on restart; not shared between instances. */
class MemoryStore implements GameStore {
  private games = new Map<string, NewGame>();
  private order: string[] = [];

  async saveGame(game: NewGame) {
    this.games.set(game.id, game);
    this.order.unshift(game.id);
    for (const old of this.order.splice(RECENT_KEEP)) this.games.delete(old);
  }

  async getGame(id: string) {
    const g = this.games.get(id);
    if (!g) return null;
    const { thumbnailPng: _thumb, ...game } = g;
    void _thumb;
    return game;
  }

  async getThumbnail(id: string) {
    return this.games.get(id)?.thumbnailPng ?? null;
  }

  async listRecent(limit: number) {
    return this.order
      .slice(0, limit)
      .map((id) => this.games.get(id))
      .filter((g): g is NewGame => g !== undefined)
      .map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  }
}

export function hasUpstash(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

const globalForStore = globalThis as unknown as { __doodleStore?: GameStore };

/** The process-wide store: Upstash Redis when configured, otherwise in memory. */
export function getStore(): GameStore {
  if (!globalForStore.__doodleStore) {
    if (hasUpstash()) {
      globalForStore.__doodleStore = new RedisStore(Redis.fromEnv());
    } else {
      console.warn("[store] UPSTASH_REDIS_REST_URL/TOKEN not set: using the in-memory store (data is lost on restart).");
      globalForStore.__doodleStore = new MemoryStore();
    }
  }
  return globalForStore.__doodleStore;
}

/** Share ids are nanoid(10): URL-safe alphabet. */
export const SHARE_ID = /^[A-Za-z0-9_-]{10}$/;
