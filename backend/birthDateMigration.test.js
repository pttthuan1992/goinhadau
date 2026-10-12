import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeDatabase } from './database.js';

test('birth date migration adds nullable columns and converts legacy years once without repopulating cleared dates', async () => {
  const columns = new Set();
  const employees = [
    { birth_year: 2000, birth_date: null },
    { birth_year: null, birth_date: null },
    { birth_year: 1980, birth_date: '1980-03-15' },
  ];
  const alters = [];
  const database = {
    async execute(sql, params) {
      if (sql.includes("COLUMN_NAME = 'birth_date'")) {
        assert.ok(['customers', 'employees'].includes(params[0]));
        return [columns.has(params[0]) ? [{ COLUMN_NAME: 'birth_date' }] : []];
      }
      if (/ALTER TABLE (customers|employees) ADD COLUMN birth_date/.test(sql)) {
        assert.match(sql, /birth_date DATE NULL AFTER phone/);
        const table = sql.split(' ')[2];
        alters.push(table);
        columns.add(table);
      }
      if (sql.includes("COLUMN_NAME = 'birth_year'")) return [[{ COLUMN_NAME: 'birth_year' }]];
      if (sql.includes('UPDATE employees')) {
        assert.match(sql, /birth_date = COALESCE\(birth_date, STR_TO_DATE\(CONCAT\(birth_year, '-01-01'\), '%Y-%m-%d'\)\)/);
        assert.match(sql, /birth_year = NULL\s+WHERE birth_year IS NOT NULL/);
        for (const employee of employees) {
          if (employee.birth_year !== null) {
            employee.birth_date ??= `${employee.birth_year}-01-01`;
            employee.birth_year = null;
          }
        }
      }
      if (sql.startsWith('SELECT') && sql.includes('information_schema')) return [[{}]];
      return [[]];
    },
  };
  await initializeDatabase(database);
  assert.deepEqual(alters, ['customers', 'employees']);
  assert.deepEqual(employees, [
    { birth_year: null, birth_date: '2000-01-01' },
    { birth_year: null, birth_date: null },
    { birth_year: null, birth_date: '1980-03-15' },
  ]);
  employees[0].birth_date = null;
  await initializeDatabase(database);
  assert.deepEqual(alters, ['customers', 'employees']);
  assert.equal(employees[0].birth_date, null);
});
