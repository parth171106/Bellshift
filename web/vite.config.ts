import {defineConfig} from 'vite'
export default defineConfig({
  build:{outDir:'../backend/static',emptyOutDir:true},
  server:{port:5173,strictPort:true,proxy:{'/api':{target:'http://127.0.0.1:8741',changeOrigin:true,headers:{origin:'http://127.0.0.1:8741'}}}}
})
