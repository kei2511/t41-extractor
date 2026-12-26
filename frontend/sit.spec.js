import {test,expect} from '@playwright/test'
import {readdirSync} from 'node:fs'
test.use({channel:'chrome'})
test('Alur SIT',async({page})=>{
 page.on('pageerror',console.error)
 await page.goto('http://localhost:4173/')
 await page.waitForFunction(()=>window.T42ScopeBridge,null,{timeout:4000})
 for(const width of [375,1280]){
 await page.setViewportSize({width,height:880})
 expect(await page.evaluate(()=>document.body.scrollWidth)).toBe(width)
 }
 await page.screenshot({path:'test-results/web.png'})
 const file=prefix=>'../'+readdirSync('..').find(n=>n.startsWith(prefix)&&!n.endsWith('.bak'))
 await page.setInputFiles('#file-pdf',file('ND-846'))
 await expect(page.locator('#btn-copy')).toBeEnabled()
 await page.setInputFiles('#file-docx',file('Laporan T.4.2'))
 for(const mode of ['auto','original']){
 await page.selectOption('select',mode)
 const download=page.waitForEvent('download',{timeout:5000})
 await page.locator('.primary:visible').click()
 expect((await download).suggestedFilename()).toMatch(/\.docx$/)
 }
})
