// Chỉ lớp đọc cấu hình nhóm mới gắn được trạng thái này. Không phải biến triển khai.
export const groupAccess=Symbol('groupAccess');
export const rawEnvironment=env=>env[groupAccess]?.raw??env;

export function socialNetwork(env,name){
  const raw=rawEnvironment(env);
  if(raw.SOURCE_NETWORK!=null)return raw.SOURCE_NETWORK==='authorized';
  const levels=env[groupAccess]?.levels??{};
  const permits=mode=>['manual','auto','stats'].includes(mode);
  return name==='facebook'?Object.keys(levels).some(k=>/^facebookMode\d+$/.test(k)&&permits(levels[k])):
    permits(levels[name+'Mode']);
}

export function connectionGuard(c){
  const profile=c.env?.[groupAccess];
  if(!profile)return {sql:'1',params:[]};
  if(profile.g!==c.g)return {sql:'0',params:[]};
  return {
    sql:"coalesce((SELECT max(rev) FROM settings_versions WHERE g=? AND field='connectionModes'),0)=?",
    params:[c.g,profile.rev]
  };
}
