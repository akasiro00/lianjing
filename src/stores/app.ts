import { defineStore } from 'pinia'

interface AppState {
    sidebarCollapsed: boolean;
    activeMenu: string;
    theme: 'light' | 'dark' | 'bright';
    /** 表格中证件号、卡号、手机号、姓名脱敏显示（审查报告 M-13）。默认关闭：办案时日常需要看完整号码 */
    maskSensitiveDisplay: boolean;
}

export const useAppStore = defineStore('app', {
    state: (): AppState => ({
        sidebarCollapsed: localStorage.getItem('sidebarCollapsed') === 'true',
        activeMenu: '',
        theme: (localStorage.getItem('app-theme') as 'light' | 'dark' | 'bright') || 'light',
        maskSensitiveDisplay: localStorage.getItem('mask-sensitive-display') === 'true',
    }),
    actions: {
        setMaskSensitiveDisplay(enabled: boolean) {
            this.maskSensitiveDisplay = enabled
            localStorage.setItem('mask-sensitive-display', String(enabled))
        },
        toggleSidebar() {
            this.sidebarCollapsed = !this.sidebarCollapsed
            localStorage.setItem('sidebarCollapsed', String(this.sidebarCollapsed))
        },
        setActiveMenu(menu: string) {
            this.activeMenu = menu
        },
        setTheme(theme: 'light' | 'dark' | 'bright') {
            this.theme = theme
            localStorage.setItem('app-theme', theme)
            // The actual class application should still happen in a component or util
        }
    }
})
