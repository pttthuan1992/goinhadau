import { connect } from '@tidbcloud/serverless';

function resultTuple(result) {
  if (result.types && Object.keys(result.types).length) return [result.rows];
  const insertId = Number(result.lastInsertId ?? 0);
  if (!Number.isSafeInteger(insertId)) throw new Error('Database insert ID exceeds the exact integer range');
  return [{ insertId, affectedRows: result.rowsAffected ?? 0 }];
}

async function execute(connection, sql, params = []) {
  try {
    return resultTuple(await connection.execute(sql, params, { fullResult: true }));
  } catch (error) {
    if (error.details?.code === '1062' || error.details?.code === 'ER_DUP_ENTRY') {
      error.code = 'ER_DUP_ENTRY';
    }
    throw error;
  }
}

export function createTiDBDatabase(env) {
  for (const name of ['TIDB_HOST', 'TIDB_USERNAME', 'TIDB_PASSWORD', 'TIDB_DATABASE']) {
    if (!env[name]) throw new Error(`Missing required binding: ${name}`);
  }
  const config = {
    host: env.TIDB_HOST, username: env.TIDB_USERNAME,
    password: env.TIDB_PASSWORD, database: env.TIDB_DATABASE,
  };
  return {
    execute: (sql, params) => execute(connect(config), sql, params),
    async getConnection() {
      const connection = connect(config);
      let transaction;
      return {
        execute: (sql, params) => execute(transaction ?? connection, sql, params),
        async beginTransaction() {
          if (transaction) throw new Error('Transaction already started');
          transaction = await connection.begin();
        },
        async commit() {
          if (!transaction) throw new Error('No transaction to commit');
          await transaction.commit();
          transaction = undefined;
        },
        async rollback() {
          if (transaction) {
            await transaction.rollback();
            transaction = undefined;
          }
        },
        release() {
          if (transaction) throw new Error('Connection released with an unfinished transaction');
        },
      };
    },
  };
}
