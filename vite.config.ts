import {defineConfig} from 'vite'
export default defineConfig({base:'./',worker:{format:'es'},optimizeDeps:{exclude:['cubing']},build:{target:'es2022',sourcemap:false},server:{host:'0.0.0.0'}})
