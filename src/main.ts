import { createApp } from 'vue'
import App from './App.vue'
import './styles/index.css'
import router from './router'
import { createPinia } from 'pinia'
import ErrorHandler from './services/ErrorHandler'

// Element Plus Icons
import * as ElementPlusIconsVue from '@element-plus/icons-vue'

const app = createApp(App)

// Register Element Plus Icons
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component)
}

import { initFields } from '@/utils/fields'

app.use(createPinia())
app.use(router)
app.use(ErrorHandler)

// Init fields before or after mount is fine, but better to start early.
// We call it here, it's async but state is reactive so UI will update.
initFields();

app.mount('#app')
