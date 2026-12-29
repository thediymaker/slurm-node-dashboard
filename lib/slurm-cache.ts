import { readEnv } from "@/lib/config";

// Short cache for slurmrestd reads, so what reaches slurmrestd depends on time
// and not on how many dashboards are open. Identical reads share one request
// while it's in flight and reuse its result for SLURM_CACHE_SECONDS after.
// It's per process: with several replicas, each keeps its own.
//
// Every caller gets the same objects, so don't modify what fetchSlurmData returns.

const DEFAULT_CACHE_SECONDS = 5;

export function slurmCacheMs(): number {
  const seconds = Number(readEnv("SLURM_CACHE_SECONDS") ?? DEFAULT_CACHE_SECONDS);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : DEFAULT_CACHE_SECONDS * 1000;
}

// On globalThis so routes and collectors share it even if they're bundled apart
const globalForCache = globalThis as unknown as { slurmdashApiCache?: Map<string, Promise<unknown>> };
const entries = (globalForCache.slurmdashApiCache ??= new Map());

export function cachedRead<T extends { error?: string }>(key: string, read: () => Promise<T>): Promise<T> {
  const ttl = slurmCacheMs();
  if (ttl === 0) return read();

  const existing = entries.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const pending = read();
  entries.set(key, pending);
  // A write may have dropped this entry and a newer read taken its place
  const drop = () => {
    if (entries.get(key) === pending) entries.delete(key);
  };
  // Errors go to everyone already waiting, but the next read tries again
  pending.then((result) => (result.error ? drop() : void setTimeout(drop, ttl).unref()), drop);
  return pending;
}

// After a write, including reads still in flight: they may predate it
export function clearSlurmCache() {
  entries.clear();
}
