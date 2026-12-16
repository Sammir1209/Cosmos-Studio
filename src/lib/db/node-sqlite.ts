import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';
import { NoopCache, type Cache } from 'drizzle-orm/cache/core';
import type { WithCacheConfig } from 'drizzle-orm/cache/core/types';
import { entityKind } from 'drizzle-orm/entity';
import { DefaultLogger, NoopLogger, type Logger } from 'drizzle-orm/logger';
import {
  createTableRelationsHelpers,
  extractTablesRelationalConfig,
  type RelationalSchemaConfig,
  type TablesRelationalConfig,
} from 'drizzle-orm/relations';
import { fillPlaceholders, sql, type Query } from 'drizzle-orm/sql';
import { SQLiteTransaction } from 'drizzle-orm/sqlite-core';
import { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core/db';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core/dialect';
import type { SelectedFieldsOrdered } from 'drizzle-orm/sqlite-core/query-builders/select.types';
import {
  SQLitePreparedQuery as PreparedQueryBase,
  SQLiteSession,
  type PreparedQueryConfig as PreparedQueryConfigBase,
  type SQLiteExecuteMethod,
  type SQLiteTransactionConfig,
} from 'drizzle-orm/sqlite-core/session';
import * as drizzleUtils from 'drizzle-orm/utils';
import type { DrizzleConfig } from 'drizzle-orm/utils';

const { mapResultRow } = drizzleUtils as unknown as {
  mapResultRow: (
    columns: SelectedFieldsOrdered,
    row: unknown[],
    joinsNotNullableMap: Record<string, boolean> | undefined
  ) => Record<string, unknown>;
};

export interface NodeSQLiteRunResult {
  changes: number;
  lastInsertRowid: number;
}

type PreparedQueryConfig = Omit<PreparedQueryConfigBase, 'statement' | 'run'>;

function toSqlParams(params: unknown[]): SQLInputValue[] {
  return params.map((value) => (value === undefined ? null : (value as SQLInputValue)));
}

export class NodeSQLiteDatabase<
  TSchema extends Record<string, unknown> = Record<string, never>,
> extends BaseSQLiteDatabase<'sync', NodeSQLiteRunResult, TSchema> {
  static readonly [entityKind]: string = 'NodeSQLiteDatabase';
}

export class NodeSQLiteTransaction<
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig,
> extends SQLiteTransaction<'sync', NodeSQLiteRunResult, TFullSchema, TSchema> {
  static readonly [entityKind]: string = 'NodeSQLiteTransaction';

  constructor(
    resultType: 'sync',
    private readonly _dialect: SQLiteSyncDialect,
    private readonly _session: NodeSQLiteSession<TFullSchema, TSchema>,
    private readonly _schema: RelationalSchemaConfig<TSchema> | undefined,
    private readonly _nestedIndex = 0
  ) {
    super(resultType, _dialect, _session, _schema, _nestedIndex);
  }

  transaction<T>(
    transaction: (tx: NodeSQLiteTransaction<TFullSchema, TSchema>) => T
  ): T {
    const savepointName = `sp${this._nestedIndex}`;
    const tx = new NodeSQLiteTransaction<TFullSchema, TSchema>(
      'sync',
      this._dialect,
      this._session,
      this._schema,
      this._nestedIndex + 1
    );
    this._session.run(sql.raw(`savepoint ${savepointName}`));
    try {
      const result = transaction(tx);
      this._session.run(sql.raw(`release savepoint ${savepointName}`));
      return result;
    } catch (err) {
      this._session.run(sql.raw(`rollback to savepoint ${savepointName}`));
      throw err;
    }
  }
}

export class NodeSQLitePreparedQuery<
  T extends PreparedQueryConfig = PreparedQueryConfig,
> extends PreparedQueryBase<{
  type: 'sync';
  run: NodeSQLiteRunResult;
  all: T['all'];
  get: T['get'];
  values: T['values'];
  execute: T['execute'];
}> {
  static readonly [entityKind]: string = 'NodeSQLitePreparedQuery';
  declare joinsNotNullableMap: Record<string, boolean> | undefined;

  constructor(
    private stmt: StatementSync,
    query: Query,
    private logger: Logger,
    cache: Cache,
    queryMetadata:
      | {
          type: 'select' | 'update' | 'delete' | 'insert';
          tables: string[];
        }
      | undefined,
    cacheConfig: WithCacheConfig | undefined,
    private fields: SelectedFieldsOrdered | undefined,
    executeMethod: SQLiteExecuteMethod,
    private _isResponseInArrayMode: boolean,
    private customResultMapper?: ((rows: unknown[][]) => unknown) | undefined
  ) {
    super('sync', executeMethod, query, cache, queryMetadata, cacheConfig);
  }

  run(placeholderValues?: Record<string, unknown>): NodeSQLiteRunResult {
    const params = fillPlaceholders(this.query.params, placeholderValues ?? {});
    this.logger.logQuery(this.query.sql, params);
    const res = this.stmt.run(...toSqlParams(params));
    return {
      changes: Number(res.changes),
      lastInsertRowid: Number(res.lastInsertRowid),
    };
  }

  all(placeholderValues?: Record<string, unknown>): T['all'] {
    const { fields, joinsNotNullableMap, query, logger, stmt, customResultMapper } = this;
    if (!fields && !customResultMapper) {
      const params = fillPlaceholders(query.params, placeholderValues ?? {});
      logger.logQuery(query.sql, params);
      stmt.setReturnArrays(false);
      return stmt.all(...toSqlParams(params)) as T['all'];
    }
    const rows = this.values(placeholderValues) as unknown[][];
    if (customResultMapper) {
      return customResultMapper(rows) as T['all'];
    }
    return rows.map((row) => mapResultRow(fields!, row, joinsNotNullableMap)) as T['all'];
  }

  get(placeholderValues?: Record<string, unknown>): T['get'] {
    const params = fillPlaceholders(this.query.params, placeholderValues ?? {});
    this.logger.logQuery(this.query.sql, params);
    const { fields, stmt, joinsNotNullableMap, customResultMapper } = this;
    if (!fields && !customResultMapper) {
      stmt.setReturnArrays(false);
      return stmt.get(...toSqlParams(params)) as T['get'];
    }
    stmt.setReturnArrays(true);
    const row = stmt.get(...toSqlParams(params)) as unknown[] | undefined;
    if (!row) {
      return undefined as T['get'];
    }
    if (customResultMapper) {
      return customResultMapper([row]) as T['get'];
    }
    return mapResultRow(fields!, row, joinsNotNullableMap) as T['get'];
  }

  values(placeholderValues?: Record<string, unknown>): T['values'] {
    const params = fillPlaceholders(this.query.params, placeholderValues ?? {});
    this.logger.logQuery(this.query.sql, params);
    this.stmt.setReturnArrays(true);
    return this.stmt.all(...toSqlParams(params)) as T['values'];
  }

  isResponseInArrayMode(): boolean {
    return this._isResponseInArrayMode;
  }
}

export class NodeSQLiteSession<
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig,
> extends SQLiteSession<'sync', NodeSQLiteRunResult, TFullSchema, TSchema> {
  static readonly [entityKind]: string = 'NodeSQLiteSession';
  private logger: Logger;
  private cache: Cache;

  constructor(
    private client: DatabaseSync,
    private readonly _dialect: SQLiteSyncDialect,
    private schema: RelationalSchemaConfig<TSchema> | undefined,
    options: { logger?: Logger; cache?: Cache } = {}
  ) {
    super(_dialect);
    this.logger = options.logger ?? new NoopLogger();
    this.cache = options.cache ?? new NoopCache();
  }

  prepareQuery<T extends Omit<PreparedQueryConfig, 'run'>>(
    query: Query,
    fields: SelectedFieldsOrdered | undefined,
    executeMethod: SQLiteExecuteMethod,
    isResponseInArrayMode: boolean,
    customResultMapper?: (rows: unknown[][]) => unknown,
    queryMetadata?: {
      type: 'select' | 'update' | 'delete' | 'insert';
      tables: string[];
    },
    cacheConfig?: WithCacheConfig
  ): NodeSQLitePreparedQuery<T> {
    const stmt = this.client.prepare(query.sql);
    return new NodeSQLitePreparedQuery<T>(
      stmt,
      query,
      this.logger,
      this.cache,
      queryMetadata,
      cacheConfig,
      fields,
      executeMethod,
      isResponseInArrayMode,
      customResultMapper
    );
  }

  transaction<T>(
    transaction: (tx: NodeSQLiteTransaction<TFullSchema, TSchema>) => T,
    config: SQLiteTransactionConfig = {}
  ): T {
    const behavior = config.behavior ?? 'deferred';
    const beginSql =
      behavior === 'immediate'
        ? 'BEGIN IMMEDIATE'
        : behavior === 'exclusive'
          ? 'BEGIN EXCLUSIVE'
          : 'BEGIN DEFERRED';

    this.client.exec(beginSql);
    try {
      const tx = new NodeSQLiteTransaction<TFullSchema, TSchema>(
        'sync',
        this._dialect,
        this,
        this.schema
      );
      const result = transaction(tx);
      this.client.exec('COMMIT');
      return result;
    } catch (err) {
      this.client.exec('ROLLBACK');
      throw err;
    }
  }
}

/**
 * Crea una instancia Drizzle ORM síncrona respaldada por el módulo nativo `node:sqlite`.
 */
export function drizzleNodeSqlite<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  client: DatabaseSync,
  config: DrizzleConfig<TSchema> = {}
): NodeSQLiteDatabase<TSchema> {
  const dialect = new SQLiteSyncDialect({ casing: config.casing });
  const logger =
    config.logger === true
      ? new DefaultLogger()
      : config.logger === false
        ? undefined
        : config.logger;

  let schema: RelationalSchemaConfig<TablesRelationalConfig> | undefined;
  if (config.schema) {
    const tablesConfig = extractTablesRelationalConfig(
      config.schema,
      createTableRelationsHelpers
    );
    schema = {
      fullSchema: config.schema,
      schema: tablesConfig.tables,
      tableNamesMap: tablesConfig.tableNamesMap,
    };
  }

  const session = new NodeSQLiteSession(client, dialect, schema, { logger });
  return new NodeSQLiteDatabase('sync', dialect, session, schema) as NodeSQLiteDatabase<TSchema>;
}
