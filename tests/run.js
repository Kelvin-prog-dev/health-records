// Runs the logic and SQL tests. Usage: npm test
process.removeAllListeners('warning');
require('./logic.test.js');
require('./sql.test.js');
console.log('\nAll tests passed.');
