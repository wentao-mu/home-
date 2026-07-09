#!/bin/zsh
set -e

cd "$(dirname "$0")"

APP_URL="http://localhost:3000"
APP_HOST="127.0.0.1"
APP_PORT="3000"

echo "车辆检测线流水系统"
echo "工作目录：$(pwd)"
echo

if ! command -v docker >/dev/null 2>&1; then
  echo "未找到 Docker。请先安装并打开 Docker Desktop。"
  read -k 1 "?按任意键退出"
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "正在打开 Docker Desktop..."
  open -a Docker || true

  for _ in {1..90}; do
    if docker info >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker Desktop 还没有启动完成。请等 Docker 图标稳定后再双击本文件。"
  read -k 1 "?按任意键退出"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "首次运行，正在安装依赖..."
  npm install
fi

echo "正在启动本地数据库..."
npx supabase start

echo "正在同步本地数据库结构..."
npx supabase db push --local --yes

if lsof -iTCP:${APP_PORT} -sTCP:LISTEN >/dev/null 2>&1; then
  echo "网页服务已经在 ${APP_URL} 运行，正在打开浏览器..."
  open "${APP_URL}"
  echo "可以关闭这个窗口。"
  read -k 1 "?按任意键退出"
  exit 0
fi

echo "正在启动网页服务..."
npm run dev -- --hostname "${APP_HOST}" --port "${APP_PORT}" &
APP_PID=$!

cleanup() {
  if kill -0 "${APP_PID}" >/dev/null 2>&1; then
    kill "${APP_PID}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

for _ in {1..60}; do
  if curl -fsS "${APP_URL}" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "正在打开 ${APP_URL}"
open "${APP_URL}"
echo
echo "系统正在运行。关闭这个窗口会停止网页服务；本地数据库仍会保留。"

wait "${APP_PID}"
