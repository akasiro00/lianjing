/**
 * @file theme.ts
 * @description 主题管理 Hook，负责切换和持久化深色/浅色/明亮模式
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { ref } from 'vue';

type ThemeMode = 'dark' | 'light' | 'bright';

const currentTheme = ref<ThemeMode>((localStorage.getItem('theme') as ThemeMode) || 'light');

export function useTheme() {

    const setTheme = (mode: ThemeMode) => {
        currentTheme.value = mode;
        const html = document.documentElement;

        // 先移除所有主题类
        html.classList.remove('dark', 'light', 'bright');

        // 添加新主题类
        html.classList.add(mode);
        html.setAttribute('data-theme', mode); // 同时设置 data 属性以便 CSS 选择器使用

        localStorage.setItem('theme', mode);
    };

    const toggleTheme = () => {
        // 循环: 浅色 -> 深色 -> 明亮 -> 浅色
        if (currentTheme.value === 'light') setTheme('dark');
        else if (currentTheme.value === 'dark') setTheme('bright');
        else setTheme('light');
    };

    const initTheme = () => {
        const savedTheme = localStorage.getItem('theme') as ThemeMode;
        if (savedTheme) {
            setTheme(savedTheme);
        } else {
            // 如果没有偏好设置，默认使用浅色
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            setTheme(prefersDark ? 'dark' : 'light');
        }
    };

    return {
        currentTheme,
        setTheme,
        toggleTheme,
        initTheme
    };
}
