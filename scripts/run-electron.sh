#!/bin/bash
# Linux GPU 禁用启动脚本
# 用于解决 EGL/GBM/DRM 缓冲区分配失败导致的 SIGSEGV 崩溃

# 获取项目根目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# ============================================================================
# 强制禁用 GPU 的环境变量（必须在启动 Electron 之前设置）
# ============================================================================
export ELECTRON_DISABLE_GPU=1
export DISABLE_HARDWARE_ACCELERATION=1
export CHROMIUM_DISABLE_GPU=1
export ELECTRON_DISABLE_GPU_PROCESS=1

# Mesa/GBM 相关环境变量（强制软件渲染）
export MESA_LOADER_DRIVER_OVERRIDE=softpipe
export GALLIUM_DRIVER=llvmpipe
export LLVMPIPE_FORCE_CPU=1

# 禁用 Vulkan（可能导致额外的 GPU 初始化）
export DISABLE_VULKAN=1
export VK_ICD_FILENAMES=/dev/null

# 强制使用 X11（避免 Wayland 问题）
export GDK_BACKEND=x11
export MOZ_ENABLE_WAYLAND=0
export ELECTRON_OZONE_PLATFORM_HINT=x11
export DISABLE_WAYLAND=1

# 运行 Electron 并传递所有额外参数
exec "$PROJECT_ROOT/node_modules/.bin/electron" "$@" \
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
