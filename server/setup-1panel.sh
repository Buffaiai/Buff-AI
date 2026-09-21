#!/bin/bash
# =====================================================================
# BuffAI — 1Panel 一键安装脚本(幂等,可反复运行)
#
# 自动探测 1Panel 的 OpenResty 容器,完成:
#   1. 前端静态文件 → OpenResty 站点目录
#   2. Node 代理 → 独立 Docker 容器(与 OpenResty 同网络,容器名互访)
#   3. 生成自签名证书并监听 443(Cloudflare 代理 Full 模式可直接用)
#   4. 写入 OpenResty 站点配置并热加载
#
# 由 GitHub Actions 调用,也可在服务器手动执行:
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

# 优先使用 1panel-network,否则取第一个接入的网络
NETWORKS="$(docker inspect "$OR_CONTAINER" \
  --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{"\n"}}{{end}}' | sed '/^$/d')"
NETWORK="$(echo "$NETWORKS" | grep -E '^1panel-network$' | head -1 || true)"
[ -z "$NETWORK" ] && NETWORK="$(echo "$NETWORKS" | head -1)"
echo "✓ 使用 Docker 网络: ${NETWORK}"

# OpenResty 配置目录(宿主机路径)
CONF_HOST="$(docker inspect "$OR_CONTAINER" --format '
  {{- range .Mounts -}}
    {{- if or (eq .Destination "/usr/local/openresty/nginx/conf") (eq .Destination "/usr/local/openresty/nginx/conf/") -}}
      {{- .Source -}}
    {{- end -}}
  {{- end -}}')"
# OpenResty 网站目录(宿主机路径)
WWW_HOST="$(docker inspect "$OR_CONTAINER" --format '
  {{- range .Mounts -}}
    {{- if or (eq .Destination "/usr/local/openresty/nginx/www") (eq .Destination "/usr/local/openresty/nginx/www/") -}}
      {{- .Source -}}
    {{- end -}}
  {{- end -}}')"

if [ -z "$CONF_HOST" ] || [ -z "$WWW_HOST" ]; then
  echo "✘ 未能识别 OpenResty 的配置/网站挂载,挂载信息如下:"
  docker inspect "$OR_CONTAINER" --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
  exit 1
fi
CONF_D="${CONF_HOST}/conf.d"
SSL_DIR="${CONF_HOST}/ssl/custom"
SITE_ROOT="${WWW_HOST}/sites/${DOMAIN}/index"
echo "✓ 配置目录: ${CONF_D}"
echo "✓ 站点根目录: ${SITE_ROOT}"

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
docker run -d \
  --name "$PROXY_NAME" \
  --network "$NETWORK" \
  --restart unless-stopped \
  -e HOST=0.0.0.0 \
  -e PORT="$PROXY_PORT" \
  -v "$APP_DIR":/app \
  -w /app \
  "$IMAGE" node proxy.mjs >/dev/null
echo "✓ 代理容器已启动"

echo "===== 5. 生成自签名证书(443 端口,供 Cloudflare Full 模式回源)====="
mkdir -p "$SSL_DIR"
CRT_HOST="${SSL_DIR}/${DOMAIN}.crt"
KEY_HOST="${SSL_DIR}/${DOMAIN}.key"
if [ ! -f "$CRT_HOST" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes \
    -keyout "$KEY_HOST" -out "$CRT_HOST" -days 3650 \
    -subj "/CN=${DOMAIN}" >/dev/null 2>&1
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

    ssl_certificate     /usr/local/openresty/nginx/conf/ssl/custom/${DOMAIN}.crt;
    ssl_certificate_key /usr/local/openresty/nginx/conf/ssl/custom/${DOMAIN}.key;

    root /usr/local/openresty/nginx/www/sites/${DOMAIN}/index;
    index index.html;

    # AI 接口:按容器名反代到 Node 代理,关闭缓冲以支持流式输出
    location /api/ {
        proxy_pass http://${PROXY_NAME}:${PROXY_PORT};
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

echo "===== 7. 校验并热加载 OpenResty ====="
docker exec "$OR_CONTAINER" openresty -t
docker exec "$OR_CONTAINER" openresty -s reload
echo "✓ OpenResty 已重载"

sleep 2
echo "===== 8. 健康检查 ====="
docker exec "$PROXY_NAME" wget -qO- "http://127.0.0.1:${PROXY_PORT}/api/health" || true
echo ""
echo "===== 安装完成 ====="
echo "前端目录: ${SITE_ROOT}"
echo "代理目录: ${APP_DIR}(.env 中配置 AGNES_API_KEY)"
echo "公网 IP: $(curl -s --max-time 8 https://api.ipify.org 2>/dev/null || curl -s --max-time 8 ifconfig.me 2>/dev/null || echo '未能自动获取')"
