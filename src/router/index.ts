import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
    {
        path: '/',
        redirect: '/cases'
    },
    {
        path: '/cases',
        name: 'Cases',
        component: () => import('../views/CaseList.vue')
    },
    {
        path: '/workbench',
        name: 'Workbench',
        component: () => import('../views/WorkbenchLayout.vue')
    },
    {
        path: '/templates',
        name: 'Templates',
        component: () => import('../views/workbench/TemplateManage.vue')
    },
    {
        path: '/settings/storage',
        name: 'StorageSettings',
        component: () => import('../views/settings/StorageSettings.vue')
    },
    {
        path: '/settings/logs',
        name: 'SystemLogs',
        component: () => import('../views/settings/SystemLogs.vue')
    },
    {
        path: '/settings/schema',
        name: 'SchemaManager',
        component: () => import('../views/settings/SchemaManager.vue')
    },
    {
        path: '/settings/field-mapping',
        name: 'FieldMappingEditor',
        component: () => import('@/views/settings/FieldMappingEditor.vue'),
        meta: { title: '字典映射配置' }
    },
    {
        path: '/settings/config',
        name: 'ConfigManagement',
        component: () => import('@/views/settings/ConfigManagement.vue'),
        meta: { title: '配置管理' }
    },
    {
        path: '/settings/passwords',
        name: 'DocumentPasswordSettings',
        component: () => import('@/views/settings/DocumentPasswordSettings.vue'),
        meta: { title: '密码管理' }
    },
    {
        path: '/settings/import-adapters',
        name: 'ImportAdapterManager',
        redirect: '/templates',
        meta: { title: '导入适配器' }
    },
    {
        path: '/activation',
        name: 'Activation',
        component: () => import('@/views/activation/Activation.vue'),
        meta: { title: '软件激活' }
    }
]

const router = createRouter({
    history: createWebHashHistory(), // Use Hash history for Electron
    routes
})

router.beforeEach(async (to, from, next) => {
    if (to.path === '/activation') {
        next();
        return;
    }

    try {
        if (window.electronAPI && window.electronAPI.license) {
            const result = await window.electronAPI.license.check();
            if (!result.valid) {
                // console.warn('License invalid:', result.reason);
                next('/activation');
                return;
            }
        }
    } catch (e) {
        console.error('License check failed:', e);
        // Error handling? For fail-safe, maybe allow or block. 
        // Blocking is safer for protection.
        next('/activation');
        return;
    }

    next();
});

export default router
