import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SqliteDatabase } from "../../lib/db/client";

export interface SqliteSnapshot {
  /** 快照文件所在路径（只读临时文件）。 */
  path: string;
  /** 下载时使用的文件名，形如 `house-backup-YYYYMMDD-HHmmss.db`。 */
  filename: string;
  /** 删除临时文件与目录；幂等，重复调用安全。 */
  cleanup: () => void;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** 本地时间戳，格式 `YYYYMMDD-HHmmss`。 */
export function formatSnapshotTimestamp(now: Date = new Date()): string {
  const date = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  const time = `${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
  return `${date}-${time}`;
}

/** 下载文件名，格式 `house-backup-YYYYMMDD-HHmmss.db`。 */
export function buildSnapshotFilename(now: Date = new Date()): string {
  return `house-backup-${formatSnapshotTimestamp(now)}.db`;
}

function escapeSqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function vacuumInto(sqlite: SqliteDatabase, targetPath: string): void {
  try {
    // SQLite 允许 VACUUM INTO 的目标为表达式，优先走参数绑定避免拼 SQL。
    sqlite.prepare("VACUUM INTO ?").run(targetPath);
    return;
  } catch (bindingError) {
    try {
      // 部分 SQLite / better-sqlite3 版本不支持该语句的参数绑定，安全转义后重试。
      sqlite.prepare(`VACUUM INTO ${escapeSqlString(targetPath)}`).run();
    } catch (fallbackError) {
      const message =
        fallbackError instanceof Error
          ? fallbackError.message
          : String(fallbackError);
      throw new Error(`SQLite 快照生成失败: ${message}`, {
        cause: bindingError,
      });
    }
  }
}

/**
 * 通过 `VACUUM INTO` 生成与运行库一致的 SQLite 快照。
 * 单事务读取、兼容 WAL，且不会锁住正在使用的数据库。
 */
export function createSqliteSnapshot(
  sqlite: SqliteDatabase,
  options: { now?: Date } = {},
): SqliteSnapshot {
  const tempDir = mkdtempSync(join(tmpdir(), "house-snapshot-"));
  const snapshotPath = join(tempDir, `house-snapshot-${randomUUID()}.db`);

  try {
    vacuumInto(sqlite, snapshotPath);
  } catch (error) {
    rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }

  let cleaned = false;
  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    try {
      rmSync(snapshotPath, { force: true });
      rmSync(tempDir, { recursive: true, force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  };

  return {
    path: snapshotPath,
    filename: buildSnapshotFilename(options.now),
    cleanup,
  };
}
