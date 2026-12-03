#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------------
# WAL 模式安全在线备份脚本（VACUUM INTO + integrity_check + gzip 留存）
# ------------------------------------------------------------------
DB_PATH="${DB_PATH:-/opt/house/data/house.db}"
BACKUP_DIR="${BACKUP_DIR:-/opt/house/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DOCKER_CONTAINER="${DOCKER_CONTAINER:-house-app}"

if [[ ! -f "${DB_PATH}" ]]; then
  echo "[backup] 错误：未找到数据库文件 ${DB_PATH}" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
DB_DIR="$(cd "$(dirname "${DB_PATH}")" && pwd)"
DB_BASENAME="$(basename "${DB_PATH}")"
CONTAINER_SNAP_NAME=".backup-tmp-${TIMESTAMP}-$$.db"
CONTAINER_SNAP_HOST_PATH="${DB_DIR}/${CONTAINER_SNAP_NAME}"
TMP_SNAPSHOT="$(mktemp "${BACKUP_DIR}/.house-snapshot-${TIMESTAMP}-XXXXXX.db")"
ARCHIVE_TMP="${BACKUP_DIR}/house-${TIMESTAMP}.db.gz.tmp"
ARCHIVE_FINAL="${BACKUP_DIR}/house-${TIMESTAMP}.db.gz"

cleanup() {
  rm -f "${TMP_SNAPSHOT}" "${ARCHIVE_TMP}" "${CONTAINER_SNAP_HOST_PATH}"
}
trap cleanup EXIT

if command -v sqlite3 >/dev/null 2>&1; then
  rm -f "${TMP_SNAPSHOT}"
  sqlite3 "${DB_PATH}" "PRAGMA busy_timeout=5000; VACUUM INTO '${TMP_SNAPSHOT}';" >/dev/null
  CHECK_RESULT="$(sqlite3 "${TMP_SNAPSHOT}" "PRAGMA integrity_check;" | tr -d '\r\n')"
elif command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "${DOCKER_CONTAINER}"; then
  docker exec "${DOCKER_CONTAINER}" sh -c \
    "sqlite3 '/app/data/${DB_BASENAME}' \"PRAGMA busy_timeout=5000; VACUUM INTO '/app/data/${CONTAINER_SNAP_NAME}';\"" >/dev/null
  CHECK_RESULT="$(docker exec "${DOCKER_CONTAINER}" sqlite3 "/app/data/${CONTAINER_SNAP_NAME}" "PRAGMA integrity_check;" | tr -d '\r\n')"
  mv -f "${CONTAINER_SNAP_HOST_PATH}" "${TMP_SNAPSHOT}"
else
  echo "[backup] 错误：宿主机未安装 sqlite3，且未发现运行中的容器 ${DOCKER_CONTAINER}。" >&2
  exit 1
fi

if [[ "${CHECK_RESULT}" != "ok" ]]; then
  echo "[backup] 错误：快照完整性校验失败（PRAGMA integrity_check=${CHECK_RESULT}）" >&2
  exit 1
fi

gzip -9 -c "${TMP_SNAPSHOT}" > "${ARCHIVE_TMP}"
mv -f "${ARCHIVE_TMP}" "${ARCHIVE_FINAL}"

# 仅在新归档生成并校验通过后，清理超过留存天数的旧备份
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'house-*.db.gz' -mtime "+${RETENTION_DAYS}" -delete

BACKUP_SIZE="$(du -h "${ARCHIVE_FINAL}" | awk '{print $1}')"
echo "[backup] 完成：${ARCHIVE_FINAL} (${BACKUP_SIZE})，integrity_check=ok"
