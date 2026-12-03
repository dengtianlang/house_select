# 阿里云 ECS 轻量生产部署指南（方案 1：公网 IP + 自定义高端口 + Basic Auth）

本套件将 **北京楼市买房决策工作台（MVP 1.0）** 以最小双容器架构运行于阿里云 ECS：

- `house-app`：Next.js `standalone` + SQLite 单文件（`/app/data/house.db` 挂载宿主机 `/opt/house/data`），仅暴露内部 Docker 网络端口 `3000`，**不直接暴露公网**；启动时自动运行幂等 Drizzle 迁移与种子补齐，绝不覆盖用户既有数据。
- `house-nginx`：Nginx 反向代理容器，对外监听自定义高端口（默认 `8443`），统一强制 **HTTP Basic Auth**、两级 **请求限流**、**禁止搜索引擎收录** 与高德 JS API 2.0 **`_AMapService` 安全代理**（真实安全密钥留驻服务端，不打入浏览器 JS 包）。

---

## 1. 阿里云安全组放行规则

1. 登录阿里云控制台 → ECS 实例 → **安全组** → **入方向**：
   - **仅放行**自定义高端口（默认 `8443/TCP`，建议来源限制为你常用的家庭/公司/手机公网 IP 段，若移动端需随时访问可设为 `0.0.0.0/0`）；
   - **严禁**放行 `3000` 端口；
   - 保持 `22`（SSH）按需限制来源 IP。

---

## 2. 安装 Docker 与准备目录

在 ECS（Ubuntu / Debian / Alibaba Cloud Linux）执行：

```bash
# 1. 如未安装 Docker 与 Compose 插件，先安装
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker

# 2. 创建持久化数据、认证与备份目录（house-app 容器内 UID 为 1000）
sudo mkdir -p /opt/house/data /opt/house/auth /opt/house/backups
sudo chown -R 1000:1000 /opt/house/data
```

---

## 3. 拉取代码并配置生产环境变量

```bash
cd /opt
git clone <你的仓库地址> house-app-src
cd /opt/house-app-src

cp deploy/.env.ecs.example deploy/.env.ecs
chmod 600 deploy/.env.ecs
vim deploy/.env.ecs
```

关键变量说明（**零 Key 全部留空也能完整降级运行**）：

- `ECS_PUBLIC_PORT=8443`：对外端口（需与安全组一致）。
- `NEXT_PUBLIC_AMAP_KEY` + `AMAP_SECURITY_CODE` + `NEXT_PUBLIC_AMAP_SERVICE_HOST=/_AMapService`：
  - `NEXT_PUBLIC_AMAP_SECURITY_CODE` 保持**留空**（不打入浏览器 JS）；
  - 浏览器请求 `/_AMapService/*` 时由 `house-nginx` 自动拼接 `jscode=${AMAP_SECURITY_CODE}` 并清除 Basic Auth 头后转发给高德。
- `AMAP_WEB_SERVICE_KEY`：仅服务端容器使用，用于 `/data` 早高峰通勤与周边 POI 补全。
- `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`：可选，用于 `/data` 与 `/plates/[id]` 粘贴解析的“AI 深度提取”；不填默认走离线正则解析器。

---

## 4. 初始化 Basic Auth 访问密码

```bash
cd /opt/house-app-src
sudo ./deploy/scripts/init-auth.sh /opt/house/auth
```

脚本会交互式提示输入用户名与密码（无需在命令历史中留下明文密码），生成 `/opt/house/auth/.htpasswd`。

---

## 5. 首次构建与启动

> 注意：因 `NEXT_PUBLIC_AMAP_KEY` 会在 `next build` 阶段编译进前端静态资源，修改 `NEXT_PUBLIC_AMAP_*` 后需带 `--build` 重建镜像；修改服务端 Key（`AMAP_WEB_SERVICE_KEY`、`LLM_*`、`AMAP_SECURITY_CODE`）只需 `docker compose ... up -d` 重建容器即可。

```bash
cd /opt/house-app-src
docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml up -d --build
```

验证服务：

```bash
# 查看容器健康状态（house-app 应为 healthy）
docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml ps

# 验证未带密码访问返回 401
curl -I http://127.0.0.1:8443/api/health

# 验证带密码访问返回 200 OK
curl -u <用户名>:<密码> http://127.0.0.1:8443/api/health
```

浏览器访问：`http://<ECS公网IP>:8443`，输入刚刚设置的账号密码即可使用（手机端访问同一地址自动切换移动端底部抽屉布局）。

---

## 6. 从本机 Mac 迁移已有 `data/house.db`（可选）

如果你已在本地录入了小区和地理缓存，可通过 `/data` 页先导出一致性 `.db` 快照（或 `sqlite3 data/house.db "VACUUM INTO '/tmp/house-migrate.db'"`），再上传覆盖 ECS：

```bash
# 本机 Mac 执行
scp /path/to/house-backup.db root@<ECS_IP>:/opt/house/data/house.db.new

# ECS 执行（先停 app 再替换并修正权限）
cd /opt/house-app-src
docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml stop app
mv /opt/house/data/house.db.new /opt/house/data/house.db
rm -f /opt/house/data/house.db-wal /opt/house/data/house.db-shm
chown 1000:1000 /opt/house/data/house.db
docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml start app
```

---

## 7. 配置每日自动快照备份（`cron`）

`deploy/scripts/backup-sqlite.sh` 使用 SQLite 在线 `VACUUM INTO` 快照（WAL 模式下不锁表），强制执行 `PRAGMA integrity_check = ok` 校验并压缩为 `.db.gz`，默认保留最近 14 天。

先手工试跑一次：

```bash
sudo /opt/house-app-src/deploy/scripts/backup-sqlite.sh
ls -lh /opt/house/backups/
```

添加到系统定时任务（每日凌晨 `03:00` 备份）：

```bash
(sudo crontab -l 2>/dev/null; echo "0 3 * * * /opt/house-app-src/deploy/scripts/backup-sqlite.sh >> /var/log/house-backup.log 2>&1") | sudo crontab -
```

---

## 8. 日常升级与灾备恢复

- **代码升级**：
  ```bash
  cd /opt/house-app-src
  git pull
  docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml up -d --build
  ```
- **从备份恢复**：
  ```bash
  cd /opt/house-app-src
  docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml stop app
  gunzip -c /opt/house/backups/house-YYYYMMDD-HHMMSS.db.gz > /opt/house/data/house.db
  rm -f /opt/house/data/house.db-wal /opt/house/data/house.db-shm
  chown 1000:1000 /opt/house/data/house.db
  docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml start app
  ```
- **查看运行日志**：
  ```bash
  docker compose --env-file deploy/.env.ecs -f deploy/docker-compose.yml logs -f --tail=100
  ```
