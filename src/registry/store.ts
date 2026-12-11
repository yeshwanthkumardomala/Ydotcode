// YDOTCODE REGISTRY (Draft 1): local mock. Data stays in this browser only (localStorage).
// The interface is intentionally small so a real backend can replace it later.

export type Status = 'active' | 'suspended' | 'revoked' | 'expired';
export const STATUSES: Status[] = ['active', 'suspended', 'revoked', 'expired'];

export interface LabelRecord {
  id: string;
  name: string;
  profileId: number;
  widthMm: number;
  heightMm: number;
  status: Status;
  kind?: 'cluster' | 'frame';
  createdAt: string;
  note: string;
}

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class DuplicateIdError extends Error {
  constructor(id: string) {
    super(`ID ${id} is already registered`);
    this.name = 'DuplicateIdError';
  }
}

export class MemoryKV implements KV {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
}

export class LocalRegistry {
  constructor(
    private kv: KV,
    private key = 'ydotcode.registry.v1',
  ) {}

  list(): LabelRecord[] {
    try {
      const raw = this.kv.getItem(this.key);
      const arr = raw ? (JSON.parse(raw) as LabelRecord[]) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  private save(all: LabelRecord[]): void {
    this.kv.setItem(this.key, JSON.stringify(all));
  }

  get(id: string): LabelRecord | undefined {
    return this.list().find((r) => r.id === id);
  }

  register(input: { id: string; name: string; profileId: number; widthMm: number; heightMm: number; note?: string; kind?: 'cluster' | 'frame' }): LabelRecord {
    const all = this.list();
    if (all.some((r) => r.id === input.id)) throw new DuplicateIdError(input.id);
    const rec: LabelRecord = {
      id: input.id,
      name: input.name.trim() || 'Untitled label',
      profileId: input.profileId,
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      status: 'active',
      kind: input.kind ?? 'cluster',
      createdAt: new Date().toISOString(),
      note: input.note ?? '',
    };
    all.push(rec);
    this.save(all);
    return rec;
  }

  setStatus(id: string, status: Status): boolean {
    const all = this.list();
    const rec = all.find((r) => r.id === id);
    if (!rec) return false;
    rec.status = status;
    this.save(all);
    return true;
  }

  remove(id: string): boolean {
    const all = this.list();
    const next = all.filter((r) => r.id !== id);
    if (next.length === all.length) return false;
    this.save(next);
    return true;
  }

  exportJson(): string {
    return JSON.stringify({ format: 'ydotcode-registry', version: 1, records: this.list() }, null, 2);
  }

  /** Adds records that are not already present. Never overwrites existing IDs. */
  importJson(json: string): { added: number; skipped: number } {
    const data = JSON.parse(json) as { records?: LabelRecord[] };
    if (!data || !Array.isArray(data.records)) throw new Error('Not a YDOTCODE registry file');
    const all = this.list();
    let added = 0;
    let skipped = 0;
    for (const r of data.records) {
      if (!r || typeof r.id !== 'string' || all.some((x) => x.id === r.id)) {
        skipped++;
        continue;
      }
      all.push({ ...r, status: STATUSES.includes(r.status) ? r.status : 'active' });
      added++;
    }
    this.save(all);
    return { added, skipped };
  }
}

export function browserRegistry(): LocalRegistry {
  try {
    const k = '__ydotcode_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return new LocalRegistry(localStorage);
  } catch {
    return new LocalRegistry(new MemoryKV());
  }
}
