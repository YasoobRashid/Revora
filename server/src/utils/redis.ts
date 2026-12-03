import { Redis } from 'ioredis';

const redisConfig = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: 2,
  lazyConnect: true,
};

export const redis = new Redis(redisConfig);
export const publisher = new Redis(redisConfig);

redis.on('error', (err) => {
  console.warn('[Redis] Cache connection warning:', err.message);
});

publisher.on('error', (err) => {
  console.warn('[Redis] PubSub connection warning:', err.message);
});

export async function safeCacheGet(key: string): Promise<string | null> {
  try {
    return await redis.get(key);
  } catch {
    return null;
  }
}

export async function safeCacheSet(key: string, value: string, ttlSeconds = 60): Promise<void> {
  try {
    await redis.set(key, value, 'EX', ttlSeconds);
  } catch {
    // Graceful fallback when Redis is unavailable
  }
}

export async function safeCacheDel(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch {
    // Graceful fallback
  }
}

export async function safePublish(channel: string, payload: Record<string, unknown>): Promise<void> {
  try {
    await publisher.publish(channel, JSON.stringify(payload));
  } catch {
    // Graceful fallback
  }
}
