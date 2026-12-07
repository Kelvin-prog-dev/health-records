// Pulls the due-list SQL straight out of src/db/due.ts so the test checks the real query.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../src/db/due.ts'), 'utf8');
module.exports = src.match(/getAllAsync<DueItem>\(\s*`([\s\S]*?)`/)[1].replace("${opts.patientId ? 'AND p.id = ?' : ''}", '');
