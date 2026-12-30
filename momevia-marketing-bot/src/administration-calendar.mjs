import {blank,parseRule,nextRuns,sendChanges,scheduleStatements,deliveryBlock} from './schedule.mjs';
import {config} from './config.mjs';
import {json} from './store.mjs';
import {validField} from './settings.mjs';

const types={dailyRule:'daily',weeklyRule:'weekly',onceRule:'once'};
export const calendarFields=['scanEnabled','sendEnabled',...Object.keys(types)];
export const versionOf=(c,key)=>calendarFields.includes(key)?c.calendarVersion:c.versions[key]??0;
const current=c=>c.schedule??blank({user:c.grant.member},c.target);
function ruleValue(rule) {
  if(!rule)return 'off';
  return rule.days?rule.times.join(',')+' '+rule.days.join(','):rule.date+' '+rule.time;
}
export function calendarValues(c){
  const row=current(c),spec=JSON.parse(row.spec);
  return {scanEnabled:Boolean(row.scan),sendEnabled:Boolean(row.active&&row.target===c.target.target_version),
    dailyRule:ruleValue(spec.daily),weeklyRule:ruleValue(spec.weekly),onceRule:ruleValue(spec.once)};
}

export function acceptable(c,key,value,settings=c.s){
  if(!calendarFields.includes(key))return validField(key,value);
  if(!Object.hasOwn(types,key))return typeof value==='boolean';
  return typeof value==='string'&&value.length<=256&&
    parseRule(types[key],value.trim().split(/\s+/),settings,c.now)!==undefined;
}
export function planCalendar(c,settings,changes){
  const previous=current(c),spec=JSON.parse(previous.spec);
  const row={...previous};
  const mode=config(c.env).mode;
  if(previous.target!==c.target.target_version)row.active=0;
  let issue;
  for(const {key,value} of changes){
    if(!calendarFields.includes(key))continue;
    if(!acceptable(c,key,value,settings)){issue='invalid';continue}
    if(key==='scanEnabled')row.scan=Number(value);
    else if(key==='sendEnabled'){
      if(value){
        if(c.target.topic===null||mode==='preview'||deliveryBlock(c.env,c.g.split(':')[1]))issue='target';
        spec.deliveryMode=mode;
      }
      row.active=Number(value);
    }else spec[types[key]]=parseRule(types[key],value.trim().split(/\s+/),settings,c.now);
  }
  row.spec=json(spec);
  if(previous.owner!==c.grant.member)issue='owner';
  if(previous.claim&&previous.lease>c.now)issue='busy';
  if(row.active&&mode==='authorized'&&spec.deliveryMode!==mode)issue='target';
  const changed=sendChanges(previous,row,c.target,settings);
  const start=Math.max(c.now,row.paused_until-1);
  return {row,previous,issue,impact:{
    active:Boolean(row.active),scan:Boolean(row.scan&&settings.scanMinutes),approval:settings.approval,
    cancellations:changed?c.pending.parts:0,issue,
    next:start>=8640000000000000-1?[]:nextRuns(spec,settings,start).map(slot=>slot.date+' '+slot.time)
  }};
}
export async function calendarWrites(c,settings,plan,operation){
  const {row,previous}=plan;
  const ctx={...c,user:c.grant.member,key:'web:'+operation};
  return scheduleStatements(ctx,row,{...c.target,bot:c.grant.bot},settings,false,previous);
}
