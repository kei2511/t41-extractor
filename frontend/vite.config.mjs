import {mkdirSync,copyFileSync} from 'node:fs'
import tailwind from '@tailwindcss/vite'
mkdirSync('public/libs',{recursive:true})
for(const name of ['pdf.min.js','pdf.worker.min.js','jszip.min.js','dictionary.js'])
  copyFileSync('../libs/'+name,'public/libs/'+name)
copyFileSync('../popup.js','public/engine.js')
const server = {proxy:{'/api':'http://127.0.0.1:8081'}}
export default {server,preview:server,base:'./',plugins:[tailwind()]}
