const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

process.env.REQUIRE_API_KEY = 'true';
process.env.INTERNAL_API_KEY = 'test-secret-key';
process.env.SUPABASE_URL = 'https://mock-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';

const { setSupabaseClientForTest } = require('../src/config/supabase');
const app = require('../src/app');

function createInMemorySupabase() {
  const db = {
    tugas_praktikum: [],
    pengumpulan_tugas: [],
  };

  class QueryBuilder {
    constructor(table) {
      this.table = table;
      this.operation = 'select';
      this.filters = [];
      this.ilikeFilters = [];
      this.orFilter = null;
      this.payload = null;
      this.upsertConflict = null;
      this.singleMode = null;
      this.orderField = null;
      this.orderAsc = true;
      this.rangeBounds = null;
      this.headOnly = false;
    }

    select(_cols = '*', opts = {}) {
      if (opts && opts.head) this.headOnly = true;
      return this;
    }

    insert(record) {
      this.operation = 'insert';
      this.payload = record;
      return this;
    }

    upsert(record, opts = {}) {
      this.operation = 'upsert';
      this.payload = record;
      this.upsertConflict = opts.onConflict || null;
      return this;
    }

    update(record) {
      this.operation = 'update';
      this.payload = record;
      return this;
    }

    delete() {
      this.operation = 'delete';
      return this;
    }

    eq(field, value) {
      this.filters.push((row) => row[field] === value);
      return this;
    }

    ilike(field, pattern) {
      const escaped = String(pattern || '')
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/%/g, '.*');
      const regex = new RegExp(`^${escaped}$`, 'i');
      this.ilikeFilters.push((row) => regex.test(String(row[field] ?? '')));
      return this;
    }

    or(expr) {
      this.orFilter = expr;
      return this;
    }

    order(field, opts = {}) {
      this.orderField = field;
      this.orderAsc = opts.ascending !== false;
      return this;
    }

    range(from, to) {
      this.rangeBounds = [from, to];
      return this;
    }

    single() {
      this.singleMode = 'single';
      return this;
    }

    maybeSingle() {
      this.singleMode = 'maybeSingle';
      return this;
    }

    _matches(row) {
      if (!this.filters.every((fn) => fn(row))) return false;
      if (!this.ilikeFilters.every((fn) => fn(row))) return false;
      if (this.orFilter) {
        const match = this.orFilter.match(/%([^%]+)%/);
        if (match) {
          const term = match[1].toLowerCase();
          return (
            String(row.judul_tugas || '').toLowerCase().includes(term) ||
            String(row.nama_mk || '').toLowerCase().includes(term) ||
            String(row.kode_mk || '').toLowerCase().includes(term)
          );
        }
      }
      return true;
    }

    async _execute() {
      const rows = db[this.table];
      const now = new Date().toISOString();

      if (this.operation === 'insert') {
        const created = {
          id: this.payload.id || `TGS-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          created_at: now,
          updated_at: now,
          ...this.payload,
        };
        rows.push(created);
        return { data: this.singleMode ? created : [created], error: null };
      }

      if (this.operation === 'upsert') {
        const conflictKeys = (this.upsertConflict || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const existingIndex = rows.findIndex((r) =>
          conflictKeys.every((k) => r[k] === this.payload[k])
        );
        if (existingIndex >= 0) {
          rows[existingIndex] = {
            ...rows[existingIndex],
            ...this.payload,
            updated_at: now,
          };
          const rec = rows[existingIndex];
          return { data: this.singleMode ? rec : [rec], error: null };
        }
        const created = {
          id: this.payload.id || `KUMPUL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          created_at: now,
          updated_at: now,
          ...this.payload,
        };
        rows.push(created);
        return { data: this.singleMode ? created : [created], error: null };
      }

      if (this.operation === 'update') {
        const matched = rows.filter((r) => this._matches(r));
        const updated = matched.map((r) => {
          Object.assign(r, this.payload, { updated_at: now });
          return r;
        });
        if (this.singleMode === 'maybeSingle') {
          return { data: updated[0] || null, error: null };
        }
        if (this.singleMode === 'single') {
          return { data: updated[0] || null, error: null };
        }
        return { data: updated, error: null };
      }

      if (this.operation === 'delete') {
        const deleted = [];
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          if (this._matches(rows[i])) {
            deleted.unshift(rows[i]);
            rows.splice(i, 1);
          }
        }
        if (this.singleMode === 'maybeSingle') {
          return { data: deleted[0] || null, error: null };
        }
        return { data: deleted, error: null };
      }

      let result = rows.filter((r) => this._matches(r));
      const total = result.length;

      if (this.orderField) {
        result = [...result].sort((a, b) => {
          const av = a[this.orderField] ?? '';
          const bv = b[this.orderField] ?? '';
          return this.orderAsc ? (av > bv ? 1 : -1) : av < bv ? 1 : -1;
        });
      }

      if (this.rangeBounds) {
        const [from, to] = this.rangeBounds;
        result = result.slice(from, to + 1);
      }

      if (this.headOnly) {
        return { data: null, count: total, error: null };
      }

      if (this.singleMode === 'maybeSingle' || this.singleMode === 'single') {
        return { data: result[0] || null, error: null };
      }

      return { data: result, count: total, error: null };
    }

    then(resolve, reject) {
      return this._execute().then(resolve, reject);
    }
  }

  return {
    db,
    from(table) {
      return new QueryBuilder(table);
    },
  };
}

describe('Service Manajemen Tugas (Cloud REST API)', () => {
  let server;
  let baseUrl;
  let mockSupabase;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    setSupabaseClientForTest(null);
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    mockSupabase = createInMemorySupabase();
    setSupabaseClientForTest(mockSupabase);
  });

  it('mengembalikan info service & OpenAPI spec dengan benar', async () => {
    const rootRes = await fetch(`${baseUrl}/?format=json`);
    assert.equal(rootRes.status, 200);
    const rootJson = await rootRes.json();
    assert.equal(rootJson.service, 'service-manajemen-tugas');

    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'UP');

    const docsRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(docsRes.status, 200);
    const docsJson = await docsRes.json();
    assert.equal(docsJson.openapi, '3.0.3');
  });

  it('menolak POST /api/tugas tanpa x-api-key dan memvalidasi input', async () => {
    const unauth = await fetch(`${baseUrl}/api/tugas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(unauth.status, 401);

    const invalid = await fetch(`${baseUrl}/api/tugas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'test-secret-key',
      },
      body: JSON.stringify({ kode_mk: 'IF301' }),
    });
    assert.equal(invalid.status, 400);
  });

  it('mendukung penuh siklus CRUD + sinkronisasi by-jadwal + pengumpulan tugas', async () => {
    // 1. POST buat tugas otomatis dari jadwal
    const createRes = await fetch(`${baseUrl}/api/tugas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'test-secret-key',
      },
      body: JSON.stringify({
        jadwal_id: 'PROGDAS-M4',
        kode_mk: 'PROGDAS',
        nama_mk: 'Praktikum Pemrograman Dasar',
        judul_tugas: 'Laporan Praktikum Modul 4: Function dan Method',
        deadline: '2026-10-05T23:59:59+07:00',
        sumber: 'AUTO_JADWAL',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const tugasId = created.data.id;
    assert.equal(tugasId, 'LAPRAK-PROGDAS-M4');
    assert.equal(created.data.jadwal_id, 'PROGDAS-M4');

    // 2. Duplicate POST AUTO_JADWAL untuk jadwal_id sama mengembalikan 409
    const dupRes = await fetch(`${baseUrl}/api/tugas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'test-secret-key',
      },
      body: JSON.stringify({
        jadwal_id: 'PROGDAS-M4',
        kode_mk: 'PROGDAS',
        nama_mk: 'Praktikum Pemrograman Dasar',
        judul_tugas: 'Duplikat',
        deadline: '2026-10-05T23:59:59+07:00',
        sumber: 'AUTO_JADWAL',
      }),
    });
    assert.equal(dupRes.status, 409);

    // 3. GET by jadwalId
    const byJadwalRes = await fetch(`${baseUrl}/api/tugas/by-jadwal/PROGDAS-M4`);
    assert.equal(byJadwalRes.status, 200);
    const byJadwalJson = await byJadwalRes.json();
    assert.equal(byJadwalJson.primary_task.id, tugasId);

    // 4. PUT sinkronisasi by jadwalId
    const syncPutRes = await fetch(`${baseUrl}/api/tugas/by-jadwal/PROGDAS-M4`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'test-secret-key',
      },
      body: JSON.stringify({
        judul_tugas: 'Laporan Praktikum Modul 4 (Updated)',
        ruang_lab: 'Lab. Rekayasa Perangkat Lunak',
      }),
    });
    assert.equal(syncPutRes.status, 200);
    const syncPutJson = await syncPutRes.json();
    assert.equal(syncPutJson.data.judul_tugas, 'Laporan Praktikum Modul 4 (Updated)');

    // 5. POST pengumpulan tugas mahasiswa
    const submitRes = await fetch(`${baseUrl}/api/tugas/${tugasId}/pengumpulan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'test-secret-key',
      },
      body: JSON.stringify({
        nim: '21120124130076',
        nama_mahasiswa: 'Amanda Lalita Tri Gunawan',
        link_berkas: 'https://github.com/amanda/progdas-m4',
      }),
    });
    assert.equal(submitRes.status, 201);
    const submitJson = await submitRes.json();
    const submissionId = submitJson.data.id;
    assert.match(submissionId, /^KUMPUL-/);

    // 6. PUT review penilaian pengumpulan
    const reviewRes = await fetch(`${baseUrl}/api/pengumpulan/${submissionId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'test-secret-key',
      },
      body: JSON.stringify({
        status_review: 'DITERIMA',
        nilai: 94,
        komentar_asisten: 'Lengkap dan sesuai.',
      }),
    });
    assert.equal(reviewRes.status, 200);
    const reviewJson = await reviewRes.json();
    assert.equal(reviewJson.data.nilai, 94);

    // 7. GET statistik
    const statRes = await fetch(`${baseUrl}/api/tugas/statistik`);
    assert.equal(statRes.status, 200);
    const statJson = await statRes.json();
    assert.equal(statJson.data.total_tugas, 1);
    assert.equal(statJson.data.total_pengumpulan, 1);

    // 8. DELETE by jadwalId
    const delRes = await fetch(`${baseUrl}/api/tugas/by-jadwal/PROGDAS-M4`, {
      method: 'DELETE',
      headers: { 'x-api-key': 'test-secret-key' },
    });
    assert.equal(delRes.status, 200);

    const afterDelRes = await fetch(`${baseUrl}/api/tugas/by-jadwal/PROGDAS-M4`);
    assert.equal(afterDelRes.status, 404);
  });
});
