import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

// SKEWNONO 와 같은 출처이므로 사용자가 고른 테마를 그대로 따릅니다.
if (localStorage.getItem('nuxt-color-mode') === 'dark') document.documentElement.classList.add('dark')

createApp(App).mount('#app')
