#!/usr/bin/env bash
set -euo pipefail

# 幂等迁移与种子初始化：仅补齐缺失表和默认种子，绝不覆盖既有用户数据。
node /app/init-db.cjs

exec node /app/server.js
