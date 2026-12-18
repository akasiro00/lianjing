import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(__dirname, '../..');

describe('Linux (银河麒麟 ARM64) 打包与启动脚本配置', () => {
    it('electron-builder.json 正确配置可执行文件名、executableArgs 与 deb.afterInstall（禁止在 desktop.entry 写 Exec）', () => {
        const builderConfig = JSON.parse(
            fs.readFileSync(path.join(repoRoot, 'electron-builder.json'), 'utf8'),
        );

        expect(builderConfig.linux.executableName).toBe('lian-jing-system');
        expect(builderConfig.linux?.desktop?.entry?.Exec).toBeUndefined();

        const execArgs: string[] = builderConfig.linux?.executableArgs || [];
        expect(execArgs).toContain('--no-sandbox');
        expect(execArgs).toContain('--disable-gpu');
        expect(execArgs).toContain('--disable-gpu-compositing');
        expect(execArgs).toContain('--ozone-platform=x11');

        expect(builderConfig.deb?.afterInstall).toBe('scripts/deb-postinst');
        const fpmArgs: string[] = builderConfig.deb?.fpm || [];
        expect(fpmArgs.some((arg) => arg.includes('--after-install'))).toBe(false);
    });

    it('scripts/deb-postinst 使用 LF 换行符并指向 lian-jing-system 与安全启动参数', () => {
        const postinst = fs.readFileSync(path.join(repoRoot, 'scripts/deb-postinst'), 'utf8');

        expect(postinst).not.toContain('\r\n');
        expect(postinst).toContain('EXE_NAME="lian-jing-system"');
        expect(postinst).not.toContain('EXE_NAME="ljxt"');
        expect(postinst).toContain('lian-jing-system.real');
        expect(postinst).not.toContain('ljxt.real');
        expect(postinst).toContain('cd "$HOME"');
        expect(postinst).toContain('--no-sandbox');
        expect(postinst).toContain('--disable-gpu');
        expect(postinst).toContain('--disable-gpu-compositing');
        expect(postinst).toContain('--ozone-platform=x11');
        expect(postinst).toContain('--disable-dev-shm-usage');
        expect(postinst).not.toContain('--disable-software-rasterization');
    });

    it('scripts/after-pack.js 与 scripts/after-build.js 统一使用 lian-jing-system 且防套娃', () => {
        const afterPack = fs.readFileSync(path.join(repoRoot, 'scripts/after-pack.js'), 'utf8');
        const afterBuild = fs.readFileSync(path.join(repoRoot, 'scripts/after-build.js'), 'utf8');

        for (const content of [afterPack, afterBuild]) {
            expect(content).toContain('lian-jing-system');
            expect(content).not.toMatch(/['"]ljxt['"]/);
            expect(content).not.toContain('ljxt.backup');
            expect(content).not.toContain('ljxt.real');
            expect(content).not.toContain('ljxt.desktop');
            expect(content).toContain('#!/bin/bash');
            expect(content).toContain('cd "$HOME"');
            expect(content).toContain('--no-sandbox');
            expect(content).toContain('--disable-gpu');
            expect(content).toContain('--disable-gpu-compositing');
            expect(content).toContain('--ozone-platform=x11');
            expect(content).toContain('--disable-dev-shm-usage');
            expect(content).not.toContain('--disable-software-rasterization');
        }
    });
});
