// Minimal data-layer tests — run with: node test.js

global.localStorage = (() => {
  let store = {};
  return {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = v; },
    clear: () => { store = {}; }
  };
})();

const {
  getCheckIns, getEnergyLastSevenDays, saveCheckIn,
  getLoops, addLoop, archiveLoop, getActiveLoops,
  exportCSV
} = require('./app.js');

function test(name, fn) {
  localStorage.clear();
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    console.error(`✗ ${name}: ${e.message}`);
    process.exitCode = 1;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

test('saveCheckIn adds timestamp and persists', () => {
  const result = saveCheckIn({ mood: ['happy', 'grateful'] });
  assert(result.timestamp, 'should have timestamp');
  assert(getCheckIns().length === 1, 'should persist');
  assert(getCheckIns()[0].mood.includes('happy'), 'should store mood array');
});

test('multiple check-ins accumulate', () => {
  saveCheckIn({ mood: ['happy'] });
  saveCheckIn({ mood: ['sad'] });
  assert(getCheckIns().length === 2, 'should have 2 check-ins');
});

test('energy chart data covers seven days and averages recorded days', () => {
  const today = new Date(2026, 9, 15, 12);
  const checkins = [
    { timestamp: new Date(2026, 9, 10, 9).toISOString(), energy: 5 },
    { timestamp: new Date(2026, 9, 10, 10).toISOString(), energy: 2 },
    { timestamp: new Date(2026, 9, 15, 9).toISOString(), energy: 5 },
    { timestamp: new Date(2026, 9, 15, 10).toISOString(), energy: 6 },
    { timestamp: new Date(2026, 9, 15, 11).toISOString(), energy: 4.5 },
    { timestamp: new Date(2026, 9, 8, 9).toISOString(), energy: 'medium' },
    { timestamp: 'not-a-date', energy: 'high' }
  ];

  const { days, average } = getEnergyLastSevenDays(checkins, today);
  assert(days.length === 7, 'should include seven calendar days');
  assert(days[0].date.getDate() === 9 && days[6].date.getDate() === 15, 'should include today and six prior days');
  assert(days[1].energy === 3.5 && days[1].checkInCount === 2, 'should average multiple check-ins for a day');
  assert(days[6].energy === 5 && days[6].checkInCount === 1, 'should include level five and reject non-integer or out-of-range values');
  assert(average === 4.25, 'should average daily levels and ignore missing days');
});

test('energy chart data has no average when no energy is recorded', () => {
  const { days, average } = getEnergyLastSevenDays([], new Date(2026, 9, 15));
  assert(days.every(day => day.energy === null), 'days without energy should remain empty');
  assert(average === null, 'average should be empty when there is no energy data');
});

test('addLoop and archiveLoop', () => {
  addLoop('Work project');
  assert(getActiveLoops().length === 1, 'should have 1 active loop');
  archiveLoop('Work project');
  assert(getActiveLoops().length === 0, 'should have 0 active loops');
  assert(getLoops().length === 1, 'archived loop still in storage');
});

test('exportCSV produces valid CSV', () => {
  saveCheckIn({
    mood: ['happy', 'grateful'],
    note: 'test, with "comma"',
    openLoops: [{ name: 'X', weight: 'heavy' }]
  });
  const csv = exportCSV();
  assert(csv.startsWith('timestamp,mood,'), 'should have headers');
  assert(csv.includes('happy;grateful'), 'should include mood array');
  assert(csv.includes('"test, with ""comma"""'), 'should escape properly');
  assert(csv.includes('X:heavy'), 'should serialize loops');
});

test('exportCSV returns null when empty', () => {
  assert(exportCSV() === null, 'should return null');
});

console.log('\nAll tests passed');
