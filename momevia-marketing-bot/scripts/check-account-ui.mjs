import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

// Dùng module Admin thật, API và clipboard mô phỏng.
export async function checkAccount(browser) {
  const bundle=await build({entryPoints:[fileURLToPath(new URL('../../web/js/pages/admin/admin-workspace.js',import.meta.url))],
    bundle:true,platform:'browser',format:'iife',globalName:'adminUI',write:false});
  const context=await browser.newContext({offline:true,serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await page.goto('https://admin.example/');
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    for(const status of [{enabled:false},{enabled:false,ownAccount:'qa'},{enabled:true,ownAccount:'qa'}]){
      await page.evaluate(status=>{
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:value=>{window.copied=value}}});
        const enabled=[{href:'/admin/studio-catalog',labelKey:'admin.workspace.studio',iconName:'user'}];
        document.body.innerHTML=adminUI.adminWorkspace('/admin','',{enabled});
        adminUI.mountAdminChrome(document.querySelector('.admin-workspace'),{
          enabled,api:{get:async route=>route.endsWith('/marketing/status')?status:{}},signal:new AbortController().signal});
      },status);
      assert.equal(await page.locator('a[href="/admin/marketing"]').count(),Number(status.enabled));
      assert.equal(await page.locator('[data-copy-account]').count(),Number(!!status.ownAccount));
      if(status.ownAccount){
        await page.locator('[data-copy-account]').click({timeout:3000});
        assert.equal(await page.evaluate(()=>window.copied),status.ownAccount);
      }
    }
    console.log('PASS · S21 Chromium · Sao chép mã chính chủ trước liên kết, menu Marketing theo quyền.');
  } finally { await context.close(); }
}
