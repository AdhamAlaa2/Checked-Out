/** Request-time helpers for server components (one timestamp per render pass). */
export function nowMs(): number {
  return Date.now();
}

export function hoursSince(iso: string, now = nowMs()): number {
  return Math.round((now - new Date(iso).getTime()) / 36e5);
}

export function daysSince(iso: string, now = nowMs()): number {
  return Math.floor((now - new Date(iso).getTime()) / 864e5);
}

export function daysAgoIso(days: number, now = nowMs()): string {
  return new Date(now - days * 864e5).toISOString();
}
