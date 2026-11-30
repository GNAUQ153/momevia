import { t } from '../../core/i18n.js';
import { RESTYLE_PAIRS } from '../../shared/canvas/template-slots.js';
import { trialPath } from './guest-trial-store.js';
import { eventMediaUrl } from '../../shared/canvas/event-media.js';
import { mountPlayer } from '../gift-runtime/index.js';

// Existing designs use the mapping preview and an independent save operation.
export async function openTemplateTrial({templateId,request,navigate,sourceDesign,save,signal}) {
 if (!sourceDesign) return navigate(trialPath(templateId));
 const targets=RESTYLE_PAIRS[templateId];if(!targets)return;
 const opener=document.activeElement,dialog=document.createElement('dialog');dialog.className='template-preview-dialog';
 const heading=document.createElement('h2');heading.textContent=t('restyle.title');
 const controls=document.createElement('div');controls.className='template-preview-toolbar';
 const select=document.createElement('select');select.setAttribute('aria-label',t('restyle.target'));
 for(const id of targets){const o=document.createElement('option');o.value=id;o.textContent=t(`templates.${id}.title`);select.append(o);}
 const close=document.createElement('button');close.className='btn btn--outline';close.type='button';close.textContent=t('common.actions.close');
 controls.append(select,close);
 const review=document.createElement('button');review.type='button';review.className='btn btn--outline';review.textContent=t('restyle.review');controls.append(review);
 const status=document.createElement('p');status.setAttribute('role','status');
 const losses=document.createElement('label'),accept=document.createElement('input');accept.type='checkbox';losses.hidden=true;losses.append(accept,document.createTextNode(t('restyle.acceptMissing')));
 const host=document.createElement('div'),confirm=document.createElement('button');confirm.className='btn btn--dark';confirm.type='button';confirm.textContent=t('restyle.create');
 dialog.append(heading,controls,status,losses,confirm,host);document.body.append(dialog);
 let player,attempt=0,preview,pending=false,mutationId=crypto.randomUUID();
 function dispose(){attempt++;player?.dispose();dialog.remove();if(opener?.isConnected)opener.focus();}
 close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',dispose,{once:true});signal?.addEventListener('abort',()=>dialog.close(),{once:true});
 async function load(){
  const generation=++attempt;player?.dispose();confirm.disabled=true;status.textContent=t('catalog.detail.previewLoading');
  try{
   await save();const current=await request(`/designs/designs/${sourceDesign.id}`);const d=current.design;
   const loaded=await request(`/designs/designs/${d.id}/restyle/preview`,{targetTemplateId:select.value,expectedRevision:d.revision,expectedDocumentHash:d.documentHash});
   if(generation!==attempt||!dialog.open)return;
   preview=loaded;
   player=mountPlayer(host,{document:structuredClone(preview.document),mode:'preview',assetUrl:id=>eventMediaUrl(id)||`/api/designs/designs/${sourceDesign.id}/assets/${encodeURIComponent(id)}`});
   status.textContent=t('restyle.carried',{count:preview.carried.length});
   if(preview.missing?.length){losses.hidden=false;status.textContent+=' '+t('restyle.missing',{slots:preview.missing.join(', ')});}else losses.hidden=true;
   confirm.disabled=false;
  }catch(error){if(generation===attempt)status.textContent=error.message;}
 }
 review.addEventListener('click',()=>{mutationId=crypto.randomUUID();accept.checked=false;load();});
 select.addEventListener('change',()=>{mutationId=crypto.randomUUID();accept.checked=false;load();});
 confirm.addEventListener('click',async()=>{
  if(pending||confirm.disabled)return;pending=true;confirm.disabled=true;
  try{
   const result=await request(`/designs/designs/${sourceDesign.id}/restyle`,{targetTemplateId:select.value,targetTemplateVersionId:preview.plan.targetVersion,expectedRevision:preview.plan.sourceRevision,expectedDocumentHash:preview.plan.sourceHash,planHash:preview.planHash,acceptMissing:accept.checked,mutationId});
   dialog.close();navigate(`/design/${result.design.id}?mode=quick`);
  }catch(error){status.textContent=error.message;confirm.disabled=false;if(error.status===401){const login=document.createElement('a');login.href='/login';login.textContent=t('shell.pages.login');status.append(' ',login);}}finally{pending=false;}
 });
 dialog.showModal();close.focus();await load();
}
