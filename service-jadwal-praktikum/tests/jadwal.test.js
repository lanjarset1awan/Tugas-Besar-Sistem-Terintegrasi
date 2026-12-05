const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

const { setDbPoolForTest } = require('../src/config/database');
const env = require('../src/config/env');
const app = require('../src/app');

function createInMemoryMysqlPool() {
  const tables = {
    mata_kuliah: [
      {
        id: 1,
        kode_mk: 'PROGDAS',
        nama_mk: 'Praktikum Pemrograman Dasar',
        sks: 1,
        semester: 1,
        dosen_pengampu: 'Rinta Kridalukmana, S.Kom., M.T., Ph.D.',
      },
    ],
    jadwal_praktikum: [],
    log_sinkronisasi: [],
  };
  let nextMkId = 2;
  let nextLogId = 1;

  return {
    tables,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT 1 AS ok')) {
        return [[{ ok: 1 }]];
      }

      if (normalized.startsWith('SELECT * FROM mata_kuliah WHERE id = ?')) {
        return [tables.mata_kuliah.filter((m) => m.id === Number(params[0]))];
      }

      if (normalized.startsWith('SELECT * FROM mata_kuliah WHERE kode_mk = ?')) {
        return [tables.mata_kuliah.filter((m) => m.kode_mk === params[0])];
      }

      if (normalized.startsWith('SELECT * FROM mata_kuliah ORDER BY')) {
        return [tables.mata_kuliah];
      }

      if (normalized.startsWith('INSERT INTO mata_kuliah')) {
        const dup = tables.mata_kuliah.find((m) => m.kode_mk === params[0]);
        if (dup) {
          const err = new Error(`Duplicate entry '${params[0]}' for key 'uq_mata_kuliah_kode'`);
          err.code = 'ER_DUP_ENTRY';
          throw err;
        }
        const created = {
          id: nextMkId++,
          kode_mk: params[0],
          nama_mk: params[1],
          sks: params[2],
          semester: params[3],
          dosen_pengampu: params[4],
        };
        tables.mata_kuliah.push(created);
        return [{ insertId: created.id }];
      }

      if (normalized.startsWith('UPDATE mata_kuliah SET')) {
        const id = Number(params[params.length - 1]);
        const row = tables.mata_kuliah.find((m) => m.id === id);
        if (!row) return [{ affectedRows: 0 }];
        const setPart = normalized
          .replace(/^UPDATE mata_kuliah SET /, '')
          .replace(/ WHERE id = \?$/, '');
        const cols = setPart.split(',').map((s) => s.split('=')[0].trim());
        cols.forEach((col, idx) => {
          row[col] = params[idx];
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('SELECT COUNT(*) AS total FROM jadwal_praktikum WHERE mata_kuliah_id = ?')) {
        const total = tables.jadwal_praktikum.filter((j) => j.mata_kuliah_id === Number(params[0])).length;
        return [[{ total }]];
      }

      if (normalized.startsWith('DELETE FROM mata_kuliah WHERE id = ?')) {
        const idx = tables.mata_kuliah.findIndex((m) => m.id === Number(params[0]));
        if (idx >= 0) {
          tables.mata_kuliah.splice(idx, 1);
          return [{ affectedRows: 1 }];
        }
        return [{ affectedRows: 0 }];
      }

      if (normalized.startsWith('SELECT id FROM jadwal_praktikum WHERE id = ? OR id LIKE ?')) {
        const base = String(params[0]);
        const prefix = base + '-';
        return [tables.jadwal_praktikum.filter((j) => j.id === base || String(j.id).startsWith(prefix)).map((j) => ({ id: j.id }))];
      }

      if (normalized.startsWith('SELECT id FROM jadwal_praktikum WHERE id = ?')) {
        return [tables.jadwal_praktikum.filter((j) => String(j.id) === String(params[0])).map((j) => ({ id: j.id }))];
      }

      if (normalized.startsWith('INSERT INTO jadwal_praktikum')) {
        const created = {
          id: params[0],
          mata_kuliah_id: params[1],
          modul_ke: params[2],
          judul_pertemuan: params[3],
          topik: params[4],
          hari: params[5],
          tanggal_praktikum: params[6],
          jam_mulai: params[7],
          jam_selesai: params[8],
          ruang_lab: params[9],
          asisten_lab: params[10],
          kelas: params[11],
          kuota: params[12],
          status: params[13],
          auto_create_tugas: params[14],
          deadline_tugas_hari: params[15],
          cloud_tugas_id: null,
          cloud_tugas_status: null,
          sync_status: params[16],
          last_sync_at: null,
        };
        tables.jadwal_praktikum.push(created);
        return [{ insertId: 0, affectedRows: 1 }];
      }

      if (
        normalized.includes('FROM jadwal_praktikum j INNER JOIN mata_kuliah m') &&
        normalized.includes('WHERE j.id = ?')
      ) {
        const j = tables.jadwal_praktikum.find((x) => String(x.id) === String(params[0]));
        if (!j) return [[]];
        const m = tables.mata_kuliah.find((x) => x.id === j.mata_kuliah_id);
        return [[{ ...j, ...{ kode_mk: m.kode_mk, nama_mk: m.nama_mk, sks: m.sks, semester: m.semester, dosen_pengampu: m.dosen_pengampu } }]];
      }

      if (normalized.includes('FROM jadwal_praktikum j INNER JOIN mata_kuliah m')) {
        let rows = tables.jadwal_praktikum.map((j) => {
          const m = tables.mata_kuliah.find((x) => x.id === j.mata_kuliah_id);
          return {
            ...j,
            kode_mk: m.kode_mk,
            nama_mk: m.nama_mk,
            sks: m.sks,
            semester: m.semester,
            dosen_pengampu: m.dosen_pengampu,
          };
        });
        if (normalized.includes("j.sync_status IN ('PENDING', 'FAILED')")) {
          rows = rows.filter(
            (r) => r.auto_create_tugas === 1 && ['PENDING', 'FAILED'].includes(r.sync_status)
          );
        }
        return [rows];
      }

      if (normalized.startsWith('UPDATE jadwal_praktikum SET cloud_tugas_id = ?, cloud_tugas_status = ?, sync_status = \'SYNCED\'')) {
        const row = tables.jadwal_praktikum.find((x) => String(x.id) === String(params[2]));
        if (row) {
          row.cloud_tugas_id = params[0];
          row.cloud_tugas_status = params[1];
          row.sync_status = 'SYNCED';
          row.last_sync_at = new Date().toISOString();
        }
        return [{ affectedRows: row ? 1 : 0 }];
      }

      if (normalized.startsWith("UPDATE jadwal_praktikum SET sync_status = 'FAILED'")) {
        const row = tables.jadwal_praktikum.find((x) => String(x.id) === String(params[0]));
        if (row) row.sync_status = 'FAILED';
        return [{ affectedRows: row ? 1 : 0 }];
      }

      if (normalized.startsWith('UPDATE jadwal_praktikum SET')) {
        const id = String(params[params.length - 1]);
        const row = tables.jadwal_praktikum.find((x) => String(x.id) === id);
        if (!row) return [{ affectedRows: 0 }];
        const setPart = normalized
          .replace(/^UPDATE jadwal_praktikum SET /, '')
          .replace(/ WHERE id = \?$/, '');
        const cols = setPart.split(',').map((s) => s.split('=')[0].trim());
        cols.forEach((col, idx) => {
          row[col] = params[idx];
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('DELETE FROM jadwal_praktikum WHERE id = ?')) {
        const id = String(params[0]);
        const idx = tables.jadwal_praktikum.findIndex((x) => String(x.id) === id);
        if (idx >= 0) {
          tables.jadwal_praktikum.splice(idx, 1);
          tables.log_sinkronisasi.forEach((l) => {
            if (String(l.jadwal_id) === id) l.jadwal_id = null;
          });
          return [{ affectedRows: 1 }];
        }
        return [{ affectedRows: 0 }];
      }

      if (normalized.startsWith('INSERT INTO log_sinkronisasi')) {
        tables.log_sinkronisasi.push({
          id: nextLogId++,
          jadwal_id: params[0],
          http_method: params[1],
          target_url: params[2],
          request_payload: params[3],
          response_status: params[4],
          response_body: params[5],
          latency_ms: params[6],
          status: params[7],
          error_message: params[8],
          created_at: new Date().toISOString(),
        });
        return [{ insertId: nextLogId - 1 }];
      }

      if (normalized.startsWith('SELECT * FROM log_sinkronisasi')) {
        return [[...tables.log_sinkronisasi].reverse()];
      }

      return [[]];
    },
  };
}

function createFakeCloudServer() {
  const cloudTasks = [];
  let failMode = false;

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (failMode && req.url !== '/health') {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, message: 'Cloud Down Simulasi' }));
        return;
      }

      if (req.method === 'GET' && req.url === '/health') {
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, status: 'UP' }));
        return;
      }

      if (req.method === 'GET' && req.url.startsWith('/api/tugas/by-jadwal/')) {
        const jadwalId = decodeURIComponent(req.url.split('/').pop());
        const matched = cloudTasks.filter((t) => String(t.jadwal_id) === jadwalId);
        if (matched.length === 0) {
          res.statusCode = 404;
          res.end(JSON.stringify({ success: false, message: 'Not found' }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, primary_task: matched[0], data: matched }));
        return;
      }

      if (req.method === 'GET' && req.url.startsWith('/api/tugas')) {
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, data: cloudTasks }));
        return;
      }

      if (req.headers['x-api-key'] !== env.cloudApiKey) {
        res.statusCode = 401;
        res.end(JSON.stringify({ success: false, message: 'Invalid API Key' }));
        return;
      }

      const parsed = body ? JSON.parse(body) : {};

      if (req.method === 'POST' && req.url === '/api/tugas') {
        const taskId = parsed.jadwal_id
          ? `LAPRAK-${parsed.jadwal_id}`
          : `TGS-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const created = {
          id: taskId,
          status: 'BELUM_DIKERJAKAN',
          ...parsed,
        };
        cloudTasks.push(created);
        res.statusCode = 201;
        res.end(JSON.stringify({ success: true, data: created }));
        return;
      }

      if (req.method === 'PUT' && req.url.startsWith('/api/tugas/by-jadwal/')) {
        const jadwalId = decodeURIComponent(req.url.split('/').pop());
        const task = cloudTasks.find((t) => String(t.jadwal_id) === jadwalId);
        if (!task) {
          res.statusCode = 404;
          res.end(JSON.stringify({ success: false, message: 'Not found' }));
          return;
        }
        Object.assign(task, parsed);
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, data: task }));
        return;
      }

      if (req.method === 'DELETE' && req.url.startsWith('/api/tugas/by-jadwal/')) {
        const jadwalId = decodeURIComponent(req.url.split('/').pop());
        const idx = cloudTasks.findIndex((t) => String(t.jadwal_id) === jadwalId);
        if (idx < 0) {
          res.statusCode = 404;
          res.end(JSON.stringify({ success: false, message: 'Not found' }));
          return;
        }
        const [removed] = cloudTasks.splice(idx, 1);
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, data: [removed] }));
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ success: false }));
    });
  });

  return {
    server,
    cloudTasks,
    setFailMode(v) {
      failMode = v;
    },
  };
}

describe('Service Jadwal Praktikum (Lokal MySQL + Integrasi Cloud REST API)', () => {
  let localServer;
  let localBaseUrl;
  let fakeCloud;
  let mockPool;

  before(async () => {
    fakeCloud = createFakeCloudServer();
    await new Promise((resolve) => fakeCloud.server.listen(0, '127.0.0.1', resolve));
    const cloudPort = fakeCloud.server.address().port;
    env.cloudServiceUrl = `http://127.0.0.1:${cloudPort}`;

    localServer = http.createServer(app);
    await new Promise((resolve) => localServer.listen(0, '127.0.0.1', resolve));
    const localPort = localServer.address().port;
    localBaseUrl = `http://127.0.0.1:${localPort}`;
  });

  after(async () => {
    setDbPoolForTest(null);
    await new Promise((resolve) => localServer.close(resolve));
    await new Promise((resolve) => fakeCloud.server.close(resolve));
  });

  beforeEach(() => {
    mockPool = createInMemoryMysqlPool();
    setDbPoolForTest(mockPool);
    fakeCloud.cloudTasks.length = 0;
    fakeCloud.setFailMode(false);
  });

  it('menyediakan endpoint /health dan /api-docs.json', async () => {
    const healthRes = await fetch(`${localBaseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.local_database, 'Connected');
    assert.equal(health.cloud_service.reachable, true);

    const docsRes = await fetch(`${localBaseUrl}/api-docs.json`);
    assert.equal(docsRes.status, 200);
    const docs = await docsRes.json();
    assert.equal(docs.openapi, '3.0.3');
  });

  it('otomatis melakukan POST, GET, PUT, DELETE ke Cloud Service saat CRUD jadwal lokal', async () => {
    // 1. POST jadwal -> otomatis POST tugas di Cloud
    const createRes = await fetch(`${localBaseUrl}/api/jadwal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mata_kuliah_id: 1,
        modul_ke: 4,
        judul_pertemuan: 'Integrasi REST API Hybrid',
        tanggal_praktikum: '2026-12-10',
        jam_mulai: '08:00:00',
        jam_selesai: '10:30:00',
        ruang_lab: 'Lab Terpadu 1',
        asisten_lab: 'Rizky Pratama',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.data.id, 'PROGDAS-M4');
    assert.equal(created.data.cloud_tugas_id, 'LAPRAK-PROGDAS-M4');
    assert.equal(created.integrasi_cloud.synced, true);
    assert.equal(created.data.sync_status, 'SYNCED');
    assert.equal(fakeCloud.cloudTasks.length, 1);
    assert.equal(fakeCloud.cloudTasks[0].jadwal_id, 'PROGDAS-M4');

    const jadwalId = created.data.id;

    // 2. GET detail jadwal -> melakukan GET ke Cloud Service
    const getRes = await fetch(`${localBaseUrl}/api/jadwal/${jadwalId}`);
    assert.equal(getRes.status, 200);
    const getDetail = await getRes.json();
    assert.equal(getDetail.integrasi_cloud.http_method, 'GET');
    assert.equal(getDetail.data.tugas_cloud.id, created.data.cloud_tugas_id);

    // 3. PUT ubah jadwal -> otomatis PUT sinkronisasi tugas di Cloud
    const putRes = await fetch(`${localBaseUrl}/api/jadwal/${jadwalId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_pertemuan: 'Integrasi REST API Hybrid (Revisi)',
        ruang_lab: 'Lab Terpadu 3',
      }),
    });
    assert.equal(putRes.status, 200);
    const updated = await putRes.json();
    assert.equal(updated.integrasi_cloud.action, 'PUT');
    assert.match(fakeCloud.cloudTasks[0].judul_tugas, /Revisi/);
    assert.equal(fakeCloud.cloudTasks[0].ruang_lab, 'Lab Terpadu 3');

    // 4. DELETE jadwal -> otomatis DELETE tugas di Cloud
    const delRes = await fetch(`${localBaseUrl}/api/jadwal/${jadwalId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const deleted = await delRes.json();
    assert.equal(deleted.integrasi_cloud.deleted, true);
    assert.equal(fakeCloud.cloudTasks.length, 0);

    // 5. Cek log komunikasi merekam POST, GET, PUT, DELETE
    const logRes = await fetch(`${localBaseUrl}/api/sync-logs`);
    const logJson = await logRes.json();
    const methods = logJson.data.map((l) => l.http_method);
    assert.ok(methods.includes('POST'));
    assert.ok(methods.includes('GET'));
    assert.ok(methods.includes('PUT'));
    assert.ok(methods.includes('DELETE'));
  });

  it('menangani kegagalan Cloud dengan status FAILED dan berhasil recovery via POST /:id/sync', async () => {
    fakeCloud.setFailMode(true);

    const createRes = await fetch(`${localBaseUrl}/api/jadwal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mata_kuliah_id: 1,
        modul_ke: 5,
        judul_pertemuan: 'Resiliensi Sistem Terdistribusi',
        tanggal_praktikum: '2026-12-12',
        jam_mulai: '13:00:00',
        jam_selesai: '15:30:00',
        ruang_lab: 'Lab Komputasi',
        asisten_lab: 'Bagas',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.data.sync_status, 'FAILED');
    assert.equal(created.integrasi_cloud.synced, false);

    // Pulihkan Cloud dan retry sync
    fakeCloud.setFailMode(false);
    const retryRes = await fetch(
      `${localBaseUrl}/api/jadwal/${created.data.id}/sync`,
      { method: 'POST' }
    );
    assert.equal(retryRes.status, 200);
    const retried = await retryRes.json();
    assert.equal(retried.data.sync_status, 'SYNCED');
    assert.equal(fakeCloud.cloudTasks.length, 1);
  });

  it('mendukung tambah, edit, duplikat 409, dan hapus mata kuliah melalui /api/mata-kuliah', async () => {
    const createMk = await fetch(`${localBaseUrl}/api/mata-kuliah`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kode_mk: 'SISTEM_TERTANAM',
        nama_mk: 'Praktikum Sistem Tertanam',
        sks: 1,
        semester: 5,
        dosen_pengampu: 'Erwin Adriono, S.T., M.T.',
      }),
    });
    assert.equal(createMk.status, 201);
    const createdMk = await createMk.json();
    assert.equal(createdMk.data.kode_mk, 'SISTEM_TERTANAM');

    const dupMk = await fetch(`${localBaseUrl}/api/mata-kuliah`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kode_mk: 'SISTEM_TERTANAM',
        nama_mk: 'Duplikat',
        dosen_pengampu: 'Dosen',
      }),
    });
    assert.equal(dupMk.status, 409);

    const updateMk = await fetch(`${localBaseUrl}/api/mata-kuliah/${createdMk.data.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sks: 2 }),
    });
    assert.equal(updateMk.status, 200);
    const updatedMk = await updateMk.json();
    assert.equal(updatedMk.data.sks, 2);

    const delMk = await fetch(`${localBaseUrl}/api/mata-kuliah/${createdMk.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(delMk.status, 200);
  });
});
