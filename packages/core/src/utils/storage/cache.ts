import { CacheEntry } from '../../types';

export class StorageCache {
  private existsCache = new Map<string, CacheEntry>();
  // Short, so deletions made by another process show up within a minute.
  private readonly CACHE_TTL = 60 * 1000;
  private readonly NEGATIVE_CACHE_TTL = 30 * 1000;
  private readonly MAX_CACHE_SIZE = 10000;

  constructor() {
    setInterval(() => this.cleanup(), 10 * 60 * 1000).unref();
  }

  get(key: string): CacheEntry | undefined {
    const cached = this.existsCache.get(key);
    
    if (cached) {
      const age = Date.now() - cached.timestamp;
      const ttl = cached.exists ? this.CACHE_TTL : this.NEGATIVE_CACHE_TTL;
      
      if (age < ttl) {
        return cached;
      }
      
      this.existsCache.delete(key);
    }
    
    return undefined;
  }

  set(key: string, entry: CacheEntry): void {
    if (this.existsCache.size >= this.MAX_CACHE_SIZE) {
      this.cleanup();
    }
    
    this.existsCache.set(key, entry);
  }

  delete(key: string): void {
    this.existsCache.delete(key);
  }

  get size(): number {
    return this.existsCache.size;
  }

  getAllKeys(): string[] {
    return Array.from(this.existsCache.keys());
  }

  clear(): void {
    this.existsCache.clear();
  }

  private cleanup(): void {
    const now = Date.now();
    
    for (const [key, value] of this.existsCache.entries()) {
      const age = now - value.timestamp;
      const ttl = value.exists ? this.CACHE_TTL : this.NEGATIVE_CACHE_TTL;
      
      if (age > ttl) {
        this.existsCache.delete(key);
      }
    }
    
    if (this.existsCache.size > this.MAX_CACHE_SIZE * 0.8) {
      const entries = Array.from(this.existsCache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp);
      
      const toRemove = entries.slice(0, Math.floor(entries.length * 0.2));
      toRemove.forEach(([key]) => {
        this.existsCache.delete(key);
      });
    }
  }
}