#!/usr/bin/env bash
set -euo pipefail

AUTH_DIR="${1:-/opt/house/auth}"
USERNAME="${2:-}"
AUTH_FILE="${AUTH_DIR}/.htpasswd"

if [[ -z "${USERNAME}" ]]; then
  read -r -p "请输入 Basic Auth 登录用户名（如 admin）: " USERNAME
fi

if [[ -z "${USERNAME}" ]] || [[ "${USERNAME}" =~ [^A-Za-z0-9._-] ]]; then
  echo "错误：用户名不能为空且仅支持字母、数字、点、下划线与连字符。" >&2
  exit 1
fi

read -r -s -p "请输入用户 ${USERNAME} 的密码: " PASSWORD
echo
read -r -s -p "请再次确认密码: " PASSWORD_CONFIRM
echo

if [[ -z "${PASSWORD}" ]] || [[ "${PASSWORD}" != "${PASSWORD_CONFIRM}" ]]; then
  echo "错误：两次输入的密码不一致或为空。" >&2
  exit 1
fi

mkdir -p "${AUTH_DIR}"
umask 027

if command -v htpasswd >/dev/null 2>&1; then
  if [[ -f "${AUTH_FILE}" ]]; then
    printf '%s\n' "${PASSWORD}" | htpasswd -i "${AUTH_FILE}" "${USERNAME}"
  else
    printf '%s\n' "${PASSWORD}" | htpasswd -i -c "${AUTH_FILE}" "${USERNAME}"
  fi
elif command -v openssl >/dev/null 2>&1; then
  HASH="$(printf '%s' "${PASSWORD}" | openssl passwd -apr1 -stdin)"
  if [[ -f "${AUTH_FILE}" ]]; then
    grep -v "^${USERNAME}:" "${AUTH_FILE}" > "${AUTH_FILE}.tmp" || true
    mv "${AUTH_FILE}.tmp" "${AUTH_FILE}"
  fi
  printf '%s:%s\n' "${USERNAME}" "${HASH}" >> "${AUTH_FILE}"
else
  echo "错误：未找到 htpasswd 或 openssl，请先安装 apache2-utils 或 openssl。" >&2
  exit 1
fi

chmod 644 "${AUTH_FILE}"
echo "已写入 Basic Auth 凭据文件：${AUTH_FILE}"
