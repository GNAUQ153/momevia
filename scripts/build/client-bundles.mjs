import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {brotliCompressSync,constants} from 'node:zlib';
import {clientOutputFiles,readClientOutputFiles,pruneClientOutput} from './client-output.mjs';
import {clientSourceRevision} from '../../src/gateway/client-source.mjs';
import {buildSeoDocuments} from './seo-documents.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
// Source HTML remains readable for development. The server selects this built
// shell only after a complete build; all chunks keep content-addressed names.
export async function buildClientBundles(){
 const webRoot=path.join(root,'web'),sourceRevision=clientSourceRevision(webRoot);
 const outdir=path.join(webRoot,'assets/app'),source=fs.readFileSync(path.join(webRoot,'index.html'),'utf8');
 const previousOutputs=readClientOutputFiles(outdir);
 fs.mkdirSync(outdir,{recursive:true});
 const common={absWorkingDir:root,outdir,bundle:true,minify:true,target:'es2022',metafile:true,legalComments:'eof',logLevel:'warning'};
 const js=await build({...common,entryPoints:{app:'web/js/app.js'},format:'esm',splitting:true,external:['/assets/*'],entryNames:'[name]-[hash]',chunkNames:'chunks/[name]-[hash]',plugins:[{name:'vendor-on-demand',setup(api){api.onResolve({filter:/vendor\/(?:moveable|pixi|recipient-xlsx?)\.mjs$/},args=>({path:'/js/vendor/'+args.path.match(/(moveable|pixi|recipient-xlsx?)\.mjs$/)[0],external:true}));}}]});
 const sheets=[...source.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/css\/[^"?]+)[^"]*"[^>]*>/g)].map(m=>m[1]);
 const bundleStyles=(name,files)=>build({...common,stdin:{contents:files.map(file=>`@import ${JSON.stringify('.'+file)};`).join('\n'),resolveDir:webRoot,loader:'css'},entryNames:`${name}-[hash]`,assetNames:'[name]-[hash]',external:['/assets/*','https://*','data:*']});
 const css=await bundleStyles('styles',sheets);
 const catalogSheets=new Set(['app-fonts','tokens','base','layout','components','artwork','responsive','upgrade','pagination','preferences','brand-system','header-compact','open-me-website','open-me-system','festival','ui-system','tet-buttons'].map(name=>`/css/${name}.css`));
 const catalogCss=await bundleStyles('catalog',sheets.filter(file=>catalogSheets.has(file)));
 // Retain shared shell, gates, forms and player styles in their original order.
 const outsideReader = new Set([
   'about', 'admin-catalog-compact', 'admin-console', 'admin-library', 'admin-module-layout',
   'admin-resources-panel', 'admin-review-content', 'admin-workspace', 'creator', 'creator-artwork',
   'creator-explore', 'editor-conflict-review', 'editor-experience', 'editor-workspace',
   'finance', 'landing', 'marketing', 'marketing-immersive',
   'occasion-cards', 'open-me-website', 'studio-space',
 ]);
 const readerCss=await bundleStyles('reader',sheets.filter(file=>!outsideReader.has(path.basename(file,'.css'))));
 // Home keeps the card player, previews, sale and shared shell. Workspace-only
 // sheets join on the first navigation away from Home.
 const outsideHome=new Set(['about','finance','studio-space','editor-experience','editor-workspace','editor-conflict-review']);
 const homeCss=await bundleStyles('home',sheets.filter(file=>{
   const name=path.basename(file,'.css');
   return !outsideHome.has(name)&&!name.startsWith('admin-')&&!/^creator(?:-|$)/.test(name);
 }));
 const url=file=>'/'+path.relative(path.join(root,'web'),path.resolve(root,file)).split(path.sep).join('/');
 const entry=Object.entries(js.metafile.outputs).find(([,v])=>v.entryPoint==='web/js/app.js')[0];
 const style=Object.keys(css.metafile.outputs).find(file=>file.endsWith('.css'));
 const catalogStyle=Object.keys(catalogCss.metafile.outputs).find(file=>file.endsWith('.css'));
 const readerStyle=Object.keys(readerCss.metafile.outputs).find(file=>file.endsWith('.css'));
 const homeStyle=Object.keys(homeCss.metafile.outputs).find(file=>file.endsWith('.css'));
 function staticPreloads(file, files = new Set()) {
   for (const item of js.metafile.outputs[file]?.imports ?? []) {
     if (item.kind !== 'import-statement' || item.external || !js.metafile.outputs[item.path] || files.has(item.path)) continue;
     files.add(item.path);
     staticPreloads(item.path, files);
   }
   return files;
 }
 const preloads=staticPreloads(entry);
 const playerEntry=Object.entries(js.metafile.outputs).find(([,value])=>value.entryPoint==='web/js/features/card-studio/player.js')?.[0];
 const playerPreloads=playerEntry ? [...staticPreloads(playerEntry)].filter(file=>!preloads.has(file)&&file.endsWith('.js')) : [];
 const preloadLinks=files=>[...files].map(file=>`<link rel="modulepreload" href="${url(file)}" />`).join('\n');
 let inserted=false;
 const stylesLink=href=>`<link id="app-fonts" rel="stylesheet" href="${url(href)}" data-catalog-css="${url(catalogStyle)}" data-full-css="${url(style)}" data-reader-css="${url(readerStyle)}" data-home-css="${url(homeStyle)}" />`;
 let html=source.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="\/css\/[^">]+"[^>]*>/g,()=>{if(inserted)return '';inserted=true;return stylesLink(style);});
 html=html.replace('src="/js/app.js"',`src="${url(entry)}" data-app-build="${sourceRevision}"`).replace('</head>',preloadLinks(preloads)+'\n</head>');
 if(playerPreloads.length)html=html.replace('</body>',`<template id="reader-player-preloads">\n${preloadLinks(playerPreloads)}\n</template>\n</body>`);
 const metadata={...js.metafile,outputs:{...js.metafile.outputs,...css.metafile.outputs,...catalogCss.metafile.outputs,...readerCss.metafile.outputs,...homeCss.metafile.outputs}};
 fs.writeFileSync(path.join(outdir,'metafile.json'),JSON.stringify(metadata,null,2)+'\n');
 // Chunk rỗng (0 byte) bị bỏ sót khi tải/giải nén trên Hostinger, gây 404 khi import: ghi module rỗng hợp lệ thay thế
 for(const file of Object.keys(js.metafile.outputs).filter(f=>f.endsWith('.js')))if(fs.statSync(path.resolve(root,file)).size===0)fs.writeFileSync(path.resolve(root,file),'export{};\n');
 for(const file of Object.keys(metadata.outputs).filter(f=>/\.(js|css)$/.test(f)))fs.writeFileSync(path.resolve(root,file)+'.br',brotliCompressSync(fs.readFileSync(path.resolve(root,file)),{params:{[constants.BROTLI_PARAM_QUALITY]:11}}));
 const qrLicense=['LICENSE','LICENSE.txt','LICENSE.md'].map(file=>path.join(root,'node_modules/qrcode-generator',file)).find(file=>fs.existsSync(file));
 if(qrLicense)fs.copyFileSync(qrLicense,path.join(outdir,'QRCODE_LICENSE.txt'));
 else fs.writeFileSync(path.join(outdir,'QRCODE_NOTICE.txt'),fs.readFileSync(path.join(root,'node_modules/qrcode-generator/dist/qrcode.mjs'),'utf8').split(/\r?\n/).slice(0,17).join('\n')+'\n');
 if(clientSourceRevision(webRoot)!==sourceRevision)throw new Error('Client source changed during the build. Run the build again.');
 html=html.replace('</head>',`<!-- momevia-client-source: ${sourceRevision} -->\n</head>`);
 const seoDocuments=buildSeoDocuments(webRoot,html,{homeShell:html.replace(stylesLink(style),stylesLink(homeStyle))});
 fs.writeFileSync(path.join(outdir,'index.next.html'),html);
 fs.renameSync(path.join(outdir,'index.next.html'),path.join(outdir,'index.html'));
 const currentOutputs=clientOutputFiles(metadata,html);
 for(const file of seoDocuments)currentOutputs.add(path.relative(outdir,file).split(path.sep).join('/'));
 const removed=pruneClientOutput(outdir,currentOutputs,previousOutputs);
 if(removed)console.log(`Removed ${removed} obsolete client outputs; current and preceding build retained.`);
 console.log(`Built browser ESM chunks and ${sheets.length} stylesheets in one ordered CSS bundle.`);
}
