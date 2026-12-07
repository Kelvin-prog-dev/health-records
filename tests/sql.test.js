const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const assert = require('assert');
const { MIGRATIONS, REQUIRED_COLUMNS } = require('../.test-build/db/schema.js');
const db = new DatabaseSync(':memory:');
for (const m of MIGRATIONS) db.exec(m);
for (const c of REQUIRED_COLUMNS) {
  const cols = db.prepare(`PRAGMA table_info(${c.table})`).all();
  if (!cols.some((x) => x.name === c.column)) db.exec(`ALTER TABLE ${c.table} ADD COLUMN ${c.column} ${c.definition}`);
}
assert.ok(db.prepare('PRAGMA table_info(outbox)').all().some((x) => x.name === 'base'));
console.log('ok - migrations apply and repair adds outbox.base');
const P = (id, f, l) => db.prepare(`INSERT INTO patients (id,facility_id,first_name,last_name,sex,field_hlc,hlc,device_id,phone,sms_consent) VALUES (?,?,?,?,?,?,?,?,?,1)`).run(id,'mfl-1',f,l,'F','{}','h','d','+254712345678');
const E = (id, pid, type, date, next, hlc) => db.prepare(`INSERT INTO encounters (id,facility_id,patient_id,type,date,data,next_due,hlc,device_id) VALUES (?,?,?,?,?,?,?,?,?)`).run(id,'mfl-1',pid,type,date,'{}',next,hlc,'d');
P('p1','Amina','Otieno'); P('p2','Wanjiru','Kamau');
E('e1','p1','anc','2026-11-01','2026-12-01','a');   // superseded by e2
E('e2','p1','anc','2026-12-01','2026-12-29','b');   // next due in future
E('e3','p1','tb','2026-11-20','2026-12-04','c');    // overdue
E('e4','p2','immunization','2026-11-01',null,'d');  // schedule complete
db.prepare(`INSERT INTO sms_log (patient_id,phone,due_date,type,status,sent_at) VALUES ('p1','x','2026-12-04','tb','sent','2026-12-03T10:00:00Z')`).run();
const sql = require('./due-sql.js');
const rows = db.prepare(sql).all('2026-12-14');
assert.equal(rows.length, 1);
assert.equal(rows[0].type, 'tb'); assert.equal(rows[0].due, '2026-12-04'); assert.ok(rows[0].reminded_at);
const all = db.prepare(sql).all('9999-12-31');
assert.deepEqual(all.map(r => r.type + ':' + r.due), ['tb:2026-12-04', 'anc:2026-12-29']);
console.log('ok - due-list: latest visit per programme wins, completed drop off, reminders joined');
