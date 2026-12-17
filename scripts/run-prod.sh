#!/bin/bash
# 廉镜系统 - 生产环境启动脚本
# 用于解决 ARM64 Linux (银河麒麟) 上的 GPU 兼容性问题

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RESOURCE_DIR="${SCRIPT_DIR}/resources"

# ============================================================================
# GPU 禁用环境变量（必须在启动 Electron 之前设置）
# ============================================================================
export ELECTRON_DISABLE_GPU=1
export DISABLE_HARDWARE_ACCELERATION=1
export CHROMIUM_DISABLE_GPU=1
export ELECTRON_DISABLE_GPU_PROCESS=1

# Mesa/GBM 软件渲染
export MESA_LOADER_DRIVER_OVERRIDE=softpipe
export GALLIUM_DRIVER=llvmpipe
export LLVMPIPE_FORCE_CPU=1

# 禁用 Vulkan
export DISABLE_VULKAN=1
export VK_ICD_FILENAMES=/dev/null

# 强制使用 X11
export GDK_BACKEND=x11
export MOZ_ENABLE_WAYLAND=0
export ELECTRON_OZONE_PLATFORM_HINT=x11
export DISABLE_WAYLAND=1

# 查找 Electron 可执行文件
ELECTRON_BIN=""
if [ -f "${SCRIPT_DIR}/electron" ]; then
    ELECTRON_BIN="${SCRIPT_DIR}/electron"
elif [ -f "${SCRIPT_DIR}/lian-jing-system" ]; then
    ELECTRON_BIN="${SCRIPT_DIR}/lian-jing-system"
elif command -v electron &> /dev/null; then
    ELECTRON_BIN="$(command -v electron)"
else
    echo "错误：找不到 Electron 可执行文件"
    exit 1
fi

# 启动 Electron
exec "$ELECTRON_BIN" "$@" \
    --disable-gpu \
    --disable-gpu-compositing \
    --disable-gpu-rasterization \
    --disable-gpu-process \
    --disable-software-rasterization \
    --disable-hardware-acceleration \
    --disable-vulkan \
    --disable-vaapi-video-decoder \
    --disable-features=VaapiVideoDecoder,PlatformDecoder,Vulkan,OopRasterization,SkiaRenderer,HardwareAcceleration,AcceleratedVideoDecodeLinux,AcceleratedVideoEncodeLinux,VizDisplayCompositor \
    --no-sandbox \
    --disable-dev-shm-usage \
    --ozone-platform=x11 \
    --use-gl=swiftshader \
    --use-angle=swiftshader
