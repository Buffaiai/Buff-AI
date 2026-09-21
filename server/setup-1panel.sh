#!/bin/bash
# =====================================================================
# BuffAI — 1Panel 一键安装脚本(幂等,可反复运行)
#
# 自动探测 1Panel OpenResty 容器(兼容新旧版目录结构与 host/bridge 网络),
# 完成:前端部署、Node 代理容器、自签名证书、OpenResty 站点配置与热加载。
#
# 由 GitHub Actions 调用,也可手动执行:
#   bash /opt/buffai-deploy/server/setup-1panel.sh
# =====================================================================
set -euo pipefail

DOMAIN="ai.buffapi.cn"
STAGE="/opt/buffai-deploy"
APP_DIR="/opt/buffai-proxy"
PROXY_NAME="buffai-proxy"
PROXY_PORT="8790"
IMAGE="node:22-alpine"

echo "===== 1. 探测 OpenResty 容器 ====="
OR_CONTAINER="$(docker ps --format '{{.Names}}' | grep -i openresty | head -1 || true)"
if [ -z "$OR_CONTAINER" ]; then
  echo "✘ 未发现运行中的 OpenResty 容器,请确认 1Panel 已安装 OpenResty"
  exit 1
fi
echo "✓ OpenResty 容器: ${OR_CONTAINER}"

# 输出所有挂载,格式: 容器目标|宿主机源
mapfile -t MOUNTS < <(docker inspect "$OR_CONTAINER" \
  --format '{{range .Mounts}}{{.Destination}}|{{.Source}}{{"\n"}}{{end}}' | sed '/^|/d;/^$/d')

find_mount() {  # $1=容器内目标精确路径,输出宿主机源
  local dest="$1"
  for m in "${MOUNTS[@]}"; do
    if [ "${m%%|*}" = "$dest" ]; then echo "${m#*|}"; return 0; fi
  done
  return 1
}

# conf.d(新旧版本路径一致)
CONF_D="$(find_mount /usr/local/openresty/nginx/conf/conf.d || true)"
# ssl(可能在独立挂载,也可能随 conf 目录)
SSL_HOST="$(find_mount /usr/local/openresty/nginx/conf/ssl || true)"
# 网站根目录:新版 /www ← /opt/1panel/www;旧版 /usr/local/openresty/nginx/www
if WWW_HOST="$(find_mount /www || true)" && [ -n "$WWW_HOST" ]; then
  WWW_DEST="/www"
else
  WWW_HOST="$(find_mount /usr/local/openresty/nginx/www || true)"
  WWW_DEST="/usr/local/openresty/nginx/www"
fi

if [ -z "$CONF_D" ] || [ -z "$WWW_HOST" ]; then
  echo "✘ 未能识别 conf.d 或网站目录挂载,实际挂载:"
  printf '  %s\n' "${MOUNTS[@]}"
  exit 1
fi
# ssl 若没有独立挂载,则从 conf.d 上级推导(旧版整体挂载 conf)
if [ -z "$SSL_HOST" ]; then
  SSL_HOST="$(dirname "$CONF_D")/ssl"
fi
SITE_ROOT="${WWW_HOST}/sites/${DOMAIN}/index"
SITE_DEST="${WWW_DEST}/sites/${DOMAIN}/index"

echo "✓ conf.d(宿主机): ${CONF_D}"
echo "✓ 站点根目录(宿主机): ${SITE_ROOT}"
echo "✓ 站点根目录(容器内): ${SITE_DEST}"

# 网络模式
NETWORK="$(docker inspect "$OR_CONTAINER" --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{"\n"}}{{end}}' | sed '/^$/d' | head -1)"
echo "✓ OpenResty 网络模式: ${NETWORK}"

echo "===== 2. 安装前端文件 ====="
mkdir -p "$SITE_ROOT"
find "$SITE_ROOT" -mindepth 1 -delete 2>/dev/null || true
cp -a "${STAGE}/frontend/." "$SITE_ROOT/"
echo "✓ 前端已更新: $(ls "$SITE_ROOT" | wc -l | tr -d ' ') 个顶层条目"

echo "===== 3. 安装代理文件(保留 .env 密钥)====="
mkdir -p "$APP_DIR"
cp -a "${STAGE}/server/." "$APP_DIR/"
if [ ! -f "${APP_DIR}/.env" ]; then
  printf 'AGNES_API_KEY=\n' > "${APP_DIR}/.env"
  echo "⚠ 已生成空的 ${APP_DIR}/.env,需在其中填入 Agnes 密钥"
fi

echo "===== 4. 启动 Node 代理容器 ====="
if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "拉取 ${IMAGE} ..."
  if ! docker pull "$IMAGE"; then
    echo "官方源失败,尝试 DaoCloud 镜像源 ..."
    docker pull "docker.m.daocloud.io/${IMAGE}"
    docker tag "docker.m.daocloud.io/${IMAGE}" "$IMAGE"
  fi
fi
if docker ps -a --format '{{.Names}}' | grep -qx "$PROXY_NAME"; then
  docker rm -f "$PROXY_NAME" >/dev/null
fi

if [ "$NETWORK" = "host" ]; then
  # host 网络:代理只监听本机回环,OpenResty 经 127.0.0.1 访问
  docker run -d \
    --name "$PROXY_NAME" \
    --network host \
    --restart unless-stopped \
    -e HOST=127.0.0.1 \
    -e PORT="$PROXY_PORT" \
    -v "$APP_DIR":/app \
    -w /app \
    "$IMAGE" node proxy.mjs >/dev/null
  UPSTREAM_ADDR="127.0.0.1:${PROXY_PORT}"
else
  docker run -d \
    --name "$PROXY_NAME" \
    --network "$NETWORK" \
    --restart unless-stopped \
    -e HOST=0.0.0.0 \
    -e PORT="$PROXY_PORT" \
    -v "$APP_DIR":/app \
    -w /app \
    "$IMAGE" node proxy.mjs >/dev/null
  UPSTREAM_ADDR="${PROXY_NAME}:${PROXY_PORT}"
fi
echo "✓ 代理容器已启动,上游地址: ${UPSTREAM_ADDR}"

echo "===== 5. 生成自签名证书(443,供 Cloudflare Full 模式回源)====="
mkdir -p "$SSL_HOST"
CRT_DEST="/usr/local/openresty/nginx/conf/ssl/custom/${DOMAIN}.crt"
KEY_DEST="/usr/local/openresty/nginx/conf/ssl/custom/${DOMAIN}.key"
# 宿主机证书实际放在 ssl 挂载根的 custom/ 下
mkdir -p "${SSL_HOST}/custom"
if [ ! -f "${SSL_HOST}/custom/${DOMAIN}.crt" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes \
    -keyout "${SSL_HOST}/custom/${DOMAIN}.key" \
    -out "${SSL_HOST}/custom/${DOMAIN}.crt" \
    -days 3650 -subj "/CN=${DOMAIN}" >/dev/null 2>&1
  echo "✓ 自签名证书已生成"
else
  echo "✓ 证书已存在"
fi

echo "===== 6. 写入 OpenResty 站点配置 ====="
cat > "${CONF_D}/${DOMAIN}.conf" <<NGINX
# BuffAI 受管理配置(由 setup-1panel.sh 维护,请勿手改)
server {
    listen 80;
    listen 443 ssl;
    http2 on;
    server_name ${DOMAIN};

    ssl_certificate     ${CRT_DEST};
    ssl_certificate_key ${KEY_DEST};

    root ${SITE_DEST};
    index index.html;

    # AI 接口:反代到 Node 代理,关闭缓冲以支持流式输出
    location /api/ {
        proxy_pass http://${UPSTREAM_ADDR};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    # 单页应用回退
    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
NGINX

echo "===== 7. 预检:修复其他站点缺失的证书引用(否则全局校验失败)====="
# 遍历所有站点配置,检查 ssl_certificate / ssl_certificate_key 指向的文件
# 是否存在于容器内;缺失则在宿主机对应位置生成自签名证书补齐
for conf in "$CONF_D"/*.conf; do
  [ -f "$conf" ] || continue
  c="$(grep -E '^[[:space:]]*ssl_certificate[[:space:]]' "$conf" | head -1 \
      | sed -E 's/^[[:space:]]*ssl_certificate[[:space:]]+([^;]+);.*/\1/' || true)"
  k="$(grep -E '^[[:space:]]*ssl_certificate_key[[:space:]]' "$conf" | head -1 \
      | sed -E 's/^[[:space:]]*ssl_certificate_key[[:space:]]+([^;]+);.*/\1/' || true)"
  [ -n "$c" ] || continue
  if docker exec "$OR_CONTAINER" test -e "$c" 2>/dev/null && \
     { [ -z "$k" ] || docker exec "$OR_CONTAINER" test -e "$k" 2>/dev/null; }; then
    continue
  fi
  # 仅处理位于网站目录(/www)内的路径
  if [[ "$c" != ${WWW_DEST}/* ]]; then
    echo "⚠ 站点 $(basename "$conf") 证书缺失且不在可修复路径: ${c}"
    continue
  fi
  host_c="${WWW_HOST}${c#${WWW_DEST}}"
  host_k="${WWW_HOST}${k#${WWW_DEST}}"
  mkdir -p "$(dirname "$host_c")"
  openssl req -x509 -newkey rsa:2048 -nodes \
    -keyout "$host_k" -out "$host_c" -days 3650 \
    -subj "/CN=$(basename "$conf" .conf)" >/dev/null 2>&1
  echo "✓ 已补齐 $(basename "$conf") 的自签名证书: ${c}"
done

echo "===== 8. 校验并热加载 OpenResty ====="
docker exec "$OR_CONTAINER" openresty -t
docker exec "$OR_CONTAINER" openresty -s reload
echo "✓ OpenResty 已重载"

sleep 2
echo "===== 9. 健康检查 ====="
docker exec "$PROXY_NAME" wget -qO- "http://127.0.0.1:${PROXY_PORT}/api/health" || true
echo ""
echo "===== 安装完成 ====="
echo "前端目录: ${SITE_ROOT}"
echo "代理目录: ${APP_DIR}(.env 中配置 AGNES_API_KEY)"
echo "公网 IP: $(curl -s --max-time 8 https://api.ipify.org 2>/dev/null || curl -s --max-time 8 ifconfig.me 2>/dev/null || echo '未能自动获取')"
