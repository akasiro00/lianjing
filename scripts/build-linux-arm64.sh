#!/bin/bash

# 麒麟9000c (ARM64) 一键打包脚本
# 首次运行
# chmod +x scripts/build-linux-arm64.sh

# 用法: ./scripts/build-linux-arm64.sh


set -e # 遇到错误立即停止

echo "========================================"
echo "   开始构建 Lian Jing Xi Tong (Linux ARM64)"
echo "========================================"

# 0. 检查 Node 环境
echo "[0/5] 检查环境..."
node -v
npm -v

# 1. 清理旧构建
echo "[1/5] 清理旧构建..."
rm -rf dist
rm -rf dist-electron
rm -rf release

# 2. 安装依赖
echo "[2/5] 安装依赖..."
# 使用 npm ci 如果有 package-lock.json，否则用 install
if [ -f "package-lock.json" ]; then
    npm ci
else
    npm install
fi

# 3. 重建原生模块
# 这一步至关重要，必须确保 sqlite3 等模块是针对 Electron 的 ABI 编译的
echo "[3/5] 重建原生模块 (针对 Electron)..."
# 强制重建所有模块
./node_modules/.bin/electron-rebuild -f

# 4. 执行构建
echo "[4/5] 开始打包..."
# 这里的 build 命令会触发 vite build && build:electron && electron-builder
npm run build

echo "========================================"
echo "   构建完成！"
echo "   输出目录: dist_electron"
echo "========================================"
