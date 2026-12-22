import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument } from '../../../../web/js/shared/canvas/documents/presets.js';
import { driveBlockModels, driveElementCards } from '../../../../web/js/shared/canvas/objects/drive-elements.js';
import { naturalizeObject, addObjectAssets, OBJECT_MEDIA, naturalObjectFrame } from '../../../../web/js/shared/canvas/sources/natural-objects.js';
import { validateDocument, duplicateDocument, assetIds, publicDocument } from '../../../../web/js/shared/canvas/schema.js';
import { photoSlots } from '../../../../web/js/shared/canvas/interactions.js';
import { canonicalText } from '../../../../web/js/shared/locale.js';
import { craftObject, CRAFT_APPEARANCE } from '../../../../web/js/shared/canvas/objects/crafted-objects.js';
import { sourceGiftData, sourceGiftFrame } from '../../../../web/js/shared/canvas/sources/source-gift.js';
import { dimensionalObject } from '../../../../web/js/shared/canvas/paper/object-construction.js';
import sharp from 'sharp';
import { instantCameraSvg } from '../../../../web/js/shared/canvas/objects/instant-camera.js';
import { dimensionalCapSvg, capUndersideSvg } from '../../../../web/js/shared/canvas/objects/dimensional-art.js';
import { studioCapSvg } from '../../../../web/js/shared/canvas/objects/studio-art.js';
import { calendarMonth } from '../../../../web/js/shared/canvas/objects/drive-data.js';

test('natural opening reuses declared reviewed artwork while legacy presets remain unchanged',()=>{
 const classic=driveBlockModels('santa-gift-box')[0];assert.equal(classic.props.preset,'lid-card-v1');
 const doc=createDocument(),model=naturalizeObject(classic,canonicalText);doc.schemaVersion=doc.registryVersion=2;doc.elements=[model];doc.scenes[0].elementIds=[model.id];addObjectAssets(doc);assert.equal(model.props.assetId,undefined);assert.doesNotThrow(()=>validateDocument(doc));assert.deepEqual(assetIds(duplicateDocument(doc)),[]);assert.equal(model.props.preset,'lid-source-v6');
 model.props.assetId='undeclared-owned-image';assert.throws(()=>validateDocument(doc),/khai báo/);
});
test('current vector defaults need no image uploads while the source envelope retains its declared seal',()=>{
 for(const id of['santa-gift-box','soiree-envelope','camera-print','ribbon-diploma','cap-toss']){
  const model=driveElementCards().find(c=>c.id==='drive-'+id).create()[0],doc=createDocument();doc.schemaVersion=doc.registryVersion=2;doc.elements=[model];doc.scenes[0].elementIds=[model.id];addObjectAssets(doc);
  const refs=assetIds(doc);assert.equal(refs.length,id==='soiree-envelope'?1:0);assert(refs.every(id=>doc.assets.some(a=>a.assetId===id)));assert.deepEqual(assetIds(publicDocument(doc)),refs);assert.doesNotThrow(()=>duplicateDocument(doc));
 }
});
test('image materialization writes both the object and wax seal back into the actual model',()=>{
 const model=naturalizeObject(driveBlockModels('soiree-envelope')[0],canonicalText),slots=photoSlots(model);assert.equal(slots.length,2);slots[0].assetId='owned-object';slots[1].assetId='owned-seal';assert.equal(model.props.assetId,'owned-object');assert.equal(model.props.sealAssetId,'owned-seal');
});
test('parts retain one physical aspect at tall, wide and compact owner sizes',()=>{
 for(const [width,height]of[[338,340],[600,230],[230,600],[150,150]])for(const preset of['lid-card-natural-v3','wax-letter-natural-v3']){
  const f=naturalObjectFrame({preset},width,height);assert(f.x>=0&&f.y>=0);assert(f.x+f.width<=width+.001);assert(f.y+f.height<=height-44+.001);assert(Math.abs(f.width/f.height-(preset.startsWith('lid')?1:700/490))<.0001);
 }
});
test('explicit legacy photo style remains a photo reveal while new insertions use the volume model',()=>{
 const model=driveBlockModels('santa-gift-box')[0];model.props.preset='lid-card-natural-v3';naturalizeObject(model,canonicalText,{previousPreset:'classic'});assert.equal(model.props.preset,'lid-card-natural-v3');assert.equal(model.props.assetId,OBJECT_MEDIA.gift);
});

test('crafted blocks round-trip the full declared artwork graph without changing primitive defaults',()=>{
 for(const id of ['calendar-peel','camera-print','focus-photo','grade-stamp','ribbon-diploma','four-choice-quiz','peel-letter','tear-ticket','cap-toss']){
  const legacy=driveBlockModels(id)[0];assert.equal(legacy.props.appearance,undefined);
  const model=craftObject(legacy,canonicalText),doc=createDocument();doc.schemaVersion=doc.registryVersion=2;doc.elements=[model];doc.scenes[0].elementIds=[model.id];addObjectAssets(doc);
  assert.equal(model.props.appearance,CRAFT_APPEARANCE);assert.doesNotThrow(()=>validateDocument(doc));assert.deepEqual(assetIds(duplicateDocument(doc)),assetIds(doc));
 }
});
test('old volume style is selectable, keeps owned ribbon and validates independently of new default',()=>{
 const model=driveElementCards().find(c=>c.id==='drive-santa-gift-box').create()[0];assert.equal(model.props.preset,'lid-source-v6');model.props.preset='lid-volume-v4';naturalizeObject(model,canonicalText,{previousPreset:'lid-source-v6'});assert.equal(model.props.preset,'lid-volume-v4');model.props.assetId='owned-ribbon';naturalizeObject(model,canonicalText,{previousPreset:'lid-volume-v4'});assert.equal(model.props.assetId,'owned-ribbon');
});
test('source animation remains vector-only, immutable and has the same palette in its closed cover',()=>{const p={color:'#2D6B53',sealColor:'#C69A60',paperColor:'#FFF3DC'};const a=sourceGiftData(p),b=sourceGiftData(p);assert.deepEqual(a,b);assert.equal(a.assets.length,0);assert.equal(a.op,50);a.layers[0].nm='changed';assert.notEqual(sourceGiftData(p).layers[0].nm,'changed');assert(sourceGiftFrame(p).includes('rgb(45,107,83)'));assert(!sourceGiftFrame(p).includes('style='));});

test('three construction props validate/duplicate, unknown construction and unrelated kind are rejected',()=>{for(const kind of ['camera-print','cap-toss','calendar-peel']){const doc=createDocument(),model=driveElementCards().find(c=>c.id==='drive-'+kind).create()[0];doc.schemaVersion=doc.registryVersion=2;Object.assign(model.props,{objectConstruction:'dimensional-v2',objectDepth:10});doc.elements=[model];doc.scenes[0].elementIds=[model.id];assert.doesNotThrow(()=>validateDocument(doc));assert(dimensionalObject(model.props));const appearance=model.props.appearance;model.props.appearance='classic';assert.equal(dimensionalObject(model.props),false);model.props.appearance=appearance;const duplicate=duplicateDocument(doc);duplicate.elements[0].props.objectDepth=3;assert.equal(model.props.objectDepth,10);model.props.objectDepth=17;assert.throws(()=>validateDocument(doc));model.props.objectDepth=0;model.props.objectConstruction='unknown';assert.throws(()=>validateDocument(doc));}const doc=createDocument(),model=driveElementCards().find(c=>c.id==='drive-grade-stamp').create()[0];doc.schemaVersion=doc.registryVersion=2;model.props.objectConstruction='dimensional-v2';doc.elements=[model];doc.scenes[0].elementIds=[model.id];assert.throws(()=>validateDocument(doc));});
test('legacy illustration is stable and depth has explicit zero/max artwork without changing source colors',async()=>{const p={inkColor:'#174C83',detailColor:'#E7AE2F',accentColor:'#B52E3D'};assert.equal(instantCameraSvg(p,'same'),instantCameraSvg({...p,kind:'camera-print',appearance:'object-studio-v5',objectConstruction:'illustrated-v1'},'same'));assert.equal(studioCapSvg(p,'same'),studioCapSvg({...p,objectConstruction:'illustrated-v1'},'same'));for(const objectDepth of [0,10,16])for(const svg of [instantCameraSvg({...p,objectConstruction:'dimensional-v2',objectDepth},'camera'),dimensionalCapSvg({...p,kind:'cap-toss',appearance:'object-studio-v5',objectConstruction:'dimensional-v2',objectDepth},'cap'),capUndersideSvg({...p,kind:'cap-toss',appearance:'object-studio-v5',objectConstruction:'dimensional-v2',objectDepth},'under')]){assert(!/<script|foreignObject|href=|(?<![-\w])style\s*=/.test(svg));const ids=[...svg.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);assert((await sharp(Buffer.from(svg)).resize(220,220).png().toBuffer()).length>300);}});
test('calendar source handles leap day and month/year/timezone changes independently of construction',()=>{const leap=calendarMonth('2028-03-01T00:00:00.000Z','America/Los_Angeles','vi');assert.equal(leap.day,29);assert.equal(leap.days,29);const next=calendarMonth('2029-01-01T00:30:00.000Z','Asia/Ho_Chi_Minh','en');assert.equal(next.day,1);assert.equal(next.days,31);assert.match(next.title,/2029/);});
