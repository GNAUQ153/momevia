import {voice,opening} from './voice.mjs';
import {socialChannel,postBody,postText,production,labels} from './compose-copy.mjs';
import {confidenceText,hasDescription,publishedAge,validStamp} from './confidence.mjs';
import {clipText} from './text.mjs';
export {confidence} from './confidence.mjs';
export const channels=['tiktok','reels','threads','facebook','instagram','carousel','shorts','design','development'];
const fold=t=>t.normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
const words=t=>String(t??'').normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
// Tách theo từ. Nhận cả cách gõ thiếu dấu, nhưng hai chữ có dấu khác nghĩa
// không thay cho nhau (cuối/cưới, bản/bạn, mới/mời).
const patterns=new Map();
function phrase(spec){
  if(patterns.has(spec))return patterns.get(spec);
  const alternatives=spec.split('|').map(s=>words(s).map(word=>[word,fold(word)]));
  const test=text=>alternatives.some(seq=>seq.length&&text.some((_,start)=>
    seq.every(([word,plain],i)=>text[start+i]===word||text[start+i]===plain)));
  patterns.set(spec,test);
  return test;
}
function titleWords(title){
  const tokens=words(title);
  return tokens.map((word,i)=>{
    if((word==='thiệp'||word==='thiep')&&['can','giao','lịch','lich'].includes(tokens[i-1]))return '';
    if(word==='cuoi'&&['nam','thang','tuan','cung'].includes(tokens[i+1]))return '';
    if(word==='nhân'&&tokens[i+1]==='ái')return '';
    return word;
  });
}
// Từ khóa hồ sơ có thể nhập không dấu. Không ghép từng chữ thiếu dấu
// với chữ đã có dấu để biến một cụm còn mơ hồ thành khớp chắc chắn.
function match(tokens,profile){
  let result='none',plainTokens;
  for(const part of String(profile??'').split(/[,;|\n]+/)){
    const key=words(part);
    if(!key.length||key.length>tokens.length)continue;
    const plain=key.map(fold);
    const contains=(haystack,needle)=>haystack.some((w,i)=>w===needle[0]&&
      needle.every((word,j)=>haystack[i+j]===word));
    if(contains(tokens,key))return 'exact';
    if(contains(tokens,plain))result='plain';
    else if(key.length>1&&key.every((w,i)=>w===plain[i])){
      plainTokens??=tokens.map(fold);
      if(contains(plainTokens,key))result='plain';
    }else if(result==='none'&&tokens.some((_,i)=>key.every((w,j)=>
      tokens[i+j]===w||tokens[i+j]===plain[j])))result='partial';
  }
  return result;
}
const product=phrase('thiệp|lời mời|thư mời|mời dự|mời tham dự|tặng quà|quà tặng|sinh nhật|đám cưới|ngày cưới|lễ cưới|chúc mừng');
const formalTone=phrase('trang trọng|lịch sự|chuyên nghiệp');
export function score(item,s,now,seen=false){
  const parts=[];
  function add(key,label,value,basis){
    const w=s.weights[key];
    if(w>0)parts.push({key,label,value,basis,w});
  }
  if(hasDescription(item)){
    const t=titleWords(item.title);
    const close=product(t);
    function profilePart(key,label,profile,high,low,why){
      const hit=match(t,profile);
      const hint=hit==='partial'?' · cụm thiếu dấu một phần, cần đối chiếu':
        hit==='plain'?' · so cụm không dấu':'';
      add(key,label,hit==='exact'||hit==='plain'?high:low,why+hint);
    }
    if(close)add('product','Sản phẩm',95,'gắn với thiệp hoặc dịp tặng');
    else profilePart('product','Sản phẩm',s.brand,65,15,'đối chiếu từ khóa hồ sơ');
    if(s.audience?.trim())profilePart('audience','Đối tượng',s.audience,85,25,'từ khóa đối tượng');
    if(s.goal?.trim())profilePart('goal','Mục tiêu',s.goal,80,20,'từ khóa mục tiêu');
    const hours=publishedAge(item,now);
    if(hours!=null){
      add('timing','Thời điểm',hours<=24?95:hours<=168?70:30,'thời gian từ ngày đăng tới lúc chấm');
    }
    if(s.people!=null&&s.seconds!=null)add('feasibility','Khả thi',
      s.people>0&&s.seconds>=6?85:25,'số người và thời lượng quay màn hình');
    if(seen)add('novelty','Tính mới',10,'đã có trong kỳ trước');
  }
  const used=parts.reduce((n,p)=>n+p.w,0),total=Object.values(s.weights).reduce((n,v)=>n+v,0);
  return {value:used?Math.round(parts.reduce((n,p)=>n+p.value*p.w,0)/used):null,
    coverage:total?Math.round(100*used/total):0,parts};
}
// Chỉ phối hợp câu thuộc danh mục nội bộ đã kiểm. Không đưa văn bản phản hồi thô vào mẫu.
export function applyChoices(d,patch){
  const out={ai:patch.ai};
  // Giữ yêu cầu giọng văn và đối tượng. Chỉ dùng cách mở hợp với dịp hiện tại.
  const invitation=/ngày hẹn|ngày cưới/.test(d.focus??'');
  const specific=d.specificPurpose??!!purpose(d.subject??'');
  const custom=specific||d.tone!=='gần gũi'||d.audience!=='người nhận (đề xuất)';
  if(patch.hook){
    out.hook=custom||d.focus?d.hook:patch.hook;
    if(!custom&&d.focus){
      if(/đọc câu gì/.test(patch.hook))out.hook='Nếu bắt đầu bằng '+d.focus+', bạn muốn viết câu gì tiếp theo?';
      else if(/lịch/i.test(patch.hook)&&invitation)out.hook='Lần này, mình hẹn nhau thế nào để ai cũng nhớ?';
      else if(/bất ngờ/.test(patch.hook))out.hook='Bạn sẽ tạo một bất ngờ nhỏ từ '+d.focus+' như thế nào?';
    }
  }
  if(patch.cta)out.cta=specific||d.focus||d.goal!=='gợi ý tạo thiệp'?d.cta:patch.cta;
  if(patch.copy&&['threads','facebook'].includes(d.channel)){
    const coherent=/lỡ hẹn/.test(patch.copy)?invitation:/lời chúc/.test(patch.copy)?
      /chúc|mừng/.test(d.cta):/quà|tặng/.test(d.cta);
    out.copy=!custom&&(!d.focus||coherent)?(d.focus?'Hãy hình dung '+d.focus+'. ':'')+
      patch.copy:script(d);
  }
  return out;
}
// Mỗi dịp có câu mở, chi tiết để triển khai và hành động phù hợp. Không suy diễn sự kiện thật.
const occasions=[
  [phrase('trung thu|trăng rằm'),'Bạn nhớ nhất chiếc đèn nào trong đêm Trung thu?','ánh đèn lồng và mâm bánh dưới trăng','Gửi lời chúc Trung thu đến người bạn nhớ.'],
  [phrase('mừng thọ|chúc thọ|thượng thọ'),'Bạn muốn nhắc lại kỷ niệm nào trong ngày mừng thọ?','một bức ảnh gia đình và lời chúc sức khỏe','Viết lời chúc mừng thọ rồi gửi thiệp tới người thân.'],
  [phrase('khai trương|khánh thành'),'Bạn muốn gửi lời chúc gì cho ngày khởi đầu?','khoảnh khắc mở cửa đón những vị khách đầu tiên','Gửi lời chúc mừng nhân dịp khai trương.'],
  [phrase('đối tác'),'Điều gì khiến bạn trân trọng lần hợp tác này?','một việc hai bên cùng hoàn thành','Gửi thiệp cảm ơn đối tác và nhắc lại một đóng góp cụ thể.'],
  [phrase('sinh nhật|birthday'),'Năm nay, bạn muốn chúc gì ngoài câu “sinh nhật vui vẻ”?','một kỷ niệm bên chiếc bánh sinh nhật','Gửi lời chúc sinh nhật có tên người nhận.'],
  [phrase('họp lớp|cựu học sinh|hội khóa'),'Còn nhớ ai từng ngồi cùng bàn với mình không?','chiếc bàn học và ngày hẹn gặp lại','Gửi lời mời họp lớp cho người bạn cùng bàn.'],
  [phrase('valentine|tình yêu|tình nhân|kỷ niệm yêu'),'Điều nhỏ nào khiến bạn biết mình đã yêu?','một món quà gợi lại buổi hẹn đầu tiên','Tặng người thương tấm thiệp kể chuyện hai mình.'],
  [phrase('tết|năm mới|giao thừa'),'Tết này, lời chúc đầu tiên của bạn dành cho ai?','mâm cơm sum vầy và lời chúc đầu năm','Viết lời chúc Tết rồi gửi về nhà.'],
  [phrase('thầy cô|nhà giáo|giáo viên|tri ân thầy'),'Một lời thầy cô dặn mà bạn vẫn nhớ đến hôm nay?','dòng phấn trên bảng và điều thầy cô từng dạy','Viết lời cảm ơn và gửi thiệp đến thầy cô.'],
  [phrase('tốt nghiệp|ra trường|nhận bằng'),'Bạn muốn chia sẻ khoảnh khắc tốt nghiệp với ai?','chiếc mũ tốt nghiệp và một chặng đường đã qua','Gửi lời chúc cho bước khởi đầu tiếp theo.'],
  [phrase('đám cưới|lễ cưới|thiệp cưới|ngày cưới|thành hôn|vu quy|hôn lễ'),'Bạn muốn mở lời mời dự ngày vui thế nào?','hai cái tên cạnh ngày cưới','Gửi lời mời dự lễ cưới kèm ngày và địa điểm.'],
  [phrase('tân gia|nhà mới'),'Trong căn nhà mới, bạn muốn đón ai đầu tiên?','khung cửa nhà mới và ngày hẹn tân gia','Gửi lời mời tân gia tới những người thân thiết.'],
  [phrase('em bé|chào đời|thôi nôi|đầy tháng|sơ sinh'),'Một lời chúc cho thành viên bé nhất của nhà mình?','đôi tất nhỏ và lời chào em bé','Gửi thiệp chúc mừng tới gia đình.'],
  [phrase('khách hàng|khách thân thiết'),'Lần gần nhất bạn cảm ơn khách hàng vì một điều cụ thể là khi nào?','một lần khách góp ý và lời cảm ơn chân thành','Gửi thiệp tri ân riêng tới từng khách hàng.'],
  [phrase('quà tặng|tặng quà|bất ngờ'),'Nếu mở một đường link ra một món quà, bạn muốn thấy gì?','một hộp quà và lời nhắn bất ngờ','Tạo quà tương tác và gửi bằng link.'],
  [phrase('hẹn|lời mời|gặp nhau|tụ họp|cà phê'),'Lần tới gặp nhau, mình hẹn ở đâu?','ngày hẹn và một địa điểm quen thuộc','Gửi lời mời có đủ giờ và chỗ gặp.']
];
function suggest(title,templates){
  const normalize=t=>t.normalize('NFC').toLowerCase().trim();
  const words=t=>new Set(normalize(t).split(/[^\p{L}\d]+/u).filter(w=>w.length>1&&!['thiệp','mẫu','cho','của','một'].includes(w)));
  const keys=words(title);
  let best,ratio=0;
  for(const name of templates){
    const terms=words(name);
    const matches=[...terms].filter(w=>keys.has(w)).length;
    if(normalize(title)===normalize(name))return name;
    if(matches&&matches/terms.size>ratio&&matches>=Math.min(terms.size,2)){
      best=name;
      ratio=matches/terms.size;
    }
  }
  return best;
}
// Giữ dấu ở từ mơ hồ như “mẹ/mê” và “mời/mới”. Chỉ suy ra người nhận
// khi có dấu hiệu trực tiếp, không ghi đè đối tượng từ yêu cầu hoặc hồ sơ.
function recipientHint(value){
  const words=' '+value.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
  if(/ (ba|bố|cha) mẹ /.test(words))return words.match(/ (ba|bố|cha) mẹ /)[0].trim();
  if(/ mẹ (?!thiên nhiên )/.test(words)||/ (sinh nhat|tang|gui|ngay cua) me /.test(words))return 'mẹ';
  if(/ (ngày của|gửi|tặng|sinh nhật) (cha|bố|ba) /.test(words))return words.match(/ (?:ngày của|gửi|tặng|sinh nhật) (cha|bố|ba) /)[1];
  return '';
}

const invitedEvents=[
  [phrase('sinh nhật'),'tiệc sinh nhật'],[phrase('tốt nghiệp'),'lễ tốt nghiệp'],
  [phrase('mừng thọ'),'lễ mừng thọ'],[phrase('khai trương'),'lễ khai trương'],
  [phrase('khánh thành'),'lễ khánh thành'],[phrase('thôi nôi'),'tiệc thôi nôi'],
  [phrase('đầy tháng'),'tiệc đầy tháng'],[phrase('tân gia'),'tiệc tân gia'],
  [phrase('hội nghị'),'hội nghị'],[phrase('hội thảo'),'hội thảo'],
  [phrase('họp lớp'),'buổi họp lớp'],[phrase('hội ngộ'),'buổi họp mặt'],[phrase('kỷ niệm'),'lễ kỷ niệm'],
  [phrase('đám cưới|lễ cưới|tiệc cưới|thành hôn|vu quy|hôn lễ'),'lễ cưới']
];
const condolence=phrase('chia buồn|phân ưu|tưởng niệm');
function purpose(value,title=titleWords(value)){
  const wedding=phrase('ngày cưới|lễ cưới|đám cưới|thiệp cưới|tiệc cưới|thành hôn|vu quy|hôn lễ')(title);
  if(condolence(title))
    return ['Một kỷ niệm nào bạn muốn cùng gia đình lưu giữ?','một kỷ niệm bình dị và lời sẻ chia','Gửi riêng đôi lời thăm hỏi khi gia đình sẵn lòng đón nhận.'];
  if(wedding&&phrase('cảm ơn|tri ân|lời cảm tạ')(title))
    return ['Khoảnh khắc nào trong ngày cưới khiến bạn muốn nói lời cảm ơn?','một kỷ niệm trong ngày cưới và người đã góp mặt','Gửi lời cảm ơn riêng tới những người đã chung vui.'];
  const anniversary=wedding&&phrase('kỷ niệm|năm chung sống|năm ngày cưới')(title);
  const invitation=title.includes('mời')||phrase('mời dự|mời tham dự|mời đến|thư mời|lời mời|thiệp mời')(title);
  if(invitation){
    if(phrase('họp lớp')(title))return ['Còn nhớ ai từng ngồi cùng bàn với mình không?',
      'chiếc bàn học và ngày hẹn gặp lại','Tạo thiệp mời họp lớp trên Momevia và gửi cho người bạn cùng bàn nhé!',
      {action:'invite',event:'buổi họp lớp'}];
    const event=anniversary?'lễ kỷ niệm ngày cưới':invitedEvents.find(([rule])=>rule(title))?.[1];
    if(event)return ['Bạn muốn ai có mặt trong '+event+'?','tên khách và ngày hẹn dự '+event,
      'Gửi lời mời dự '+event+' kèm giờ và địa điểm.',{action:'invite',event}];
    if(phrase('đối tác|khách hàng')(title))
      return ['Bạn muốn mời khách tham gia điều gì?','tên khách và lý do của cuộc hẹn','Gửi lời mời kèm thời gian và cách phản hồi.'];
  }
  if(!invitation&&phrase('cảm ơn|cảm tạ|tri ân')(title)){
    const event=invitedEvents.find(([rule])=>rule(title))?.[1];
    if(event)return ['Bạn muốn cảm ơn ai sau '+event+'?','một đóng góp đáng nhớ tại '+event,
      'Gửi lời cảm ơn và nhắc đến điều người nhận đã làm.',{action:'thanks',event}];
  }
  if(anniversary)return ['Bạn còn nhớ chi tiết nào trong ngày cưới năm ấy?','một kỷ niệm từ ngày cưới đến hôm nay',
    'Gửi lời chúc kỷ niệm ngày cưới cùng một bức ảnh đáng nhớ.'];
  if(wedding&&!invitation&&phrase('chúc mừng|mừng cưới|chúc phúc')(title))
    return ['Bạn muốn chúc đôi bạn điều gì trong ngày cưới?','lời chúc dành cho đôi bạn trong ngày cưới','Gửi thiệp chúc mừng đến đôi bạn.'];
}

export function template(s,item,variant=0){
  const channel=s.channels[0]??'nháp';
  const title=titleWords(item.title);
  const intent=purpose(item.title,title);
  const occasion=intent?[null,...intent]:occasions.find(([pattern])=>pattern(title));
  const formal=formalTone(words(s.tone));
  const recipient=s.audience?.trim()||recipientHint(item.title);
  const focus=occasion?.[2];
  let hook=occasion?.[1]??'Bạn muốn nhắn điều gì mà lần trước chưa kịp nói?';
  let cta=occasion?.[3]??'Viết một lời riêng và gửi thiệp bằng link hoặc QR.';
  if(variant%2)hook='Thử bắt đầu từ '+(focus??'một chi tiết chỉ hai người biết')+'.';
  const quiet=condolence(title);
  const style=formal?'formal':voice(s.tone);
  if(!quiet&&style){
    let context=occasion?.[4];
    if(!context&&!intent){
      const event=phrase('sinh nhật|birthday')(title)?'sinh nhật':
        phrase('tốt nghiệp|ra trường|nhận bằng')(title)?'tốt nghiệp':
        phrase('khai trương')(title)?'khai trương':null;
      if(event)context={action:'celebrate',event};
    }
    hook=opening(style,context,variant%2,hook,recipient);
  }
  if(recipient&&!formal)hook='Dành cho '+recipient+' · '+hook;
  if(quiet){
    hook=recipient?'Xin gửi lời chia buồn chân thành đến '+recipient+'.':'Xin được chia buồn cùng gia đình.';
    cta=occasion[3];
  }
  else if(phrase('bình luận|phản hồi|tương tác')(words(s.goal)))cta='Bạn sẽ viết gì trên thiệp? Chia sẻ một câu bên dưới.';
  else if(phrase('chia sẻ')(words(s.goal)))cta='Chia sẻ đường dẫn tới tấm thiệp với '+(recipient||'người bạn nghĩ đến')+'.';
  else if(phrase('thử nghiệm|dùng thử')(words(s.goal)))cta='Thử viết một câu trên thiệp trước khi gửi.';
  else if(phrase('họp lớp')(title)&&!phrase('cảm ơn|tri ân')(title)){
    if(phrase('thầy cô|giáo viên')(words(recipient))){
      hook='Kính mời '+recipient+' về dự buổi họp lớp cùng chúng em.';
      cta='Cùng gửi thiệp Momevia đến người đã dìu dắt lớp mình.';
    }else if(formal)cta='Xin mời bạn gửi thiệp họp lớp Momevia đến những người bạn muốn gặp lại.';
    else if(!style&&!recipient&&!variant){
      if(channel==='threads'){
        hook='Họp lớp mà nhắn “Trân trọng kính mời” cho đứa ngồi cạnh thì nghe lạ quá nhỉ?';
        cta='Thử viết một câu thật giống hai đứa trên thiệp Momevia nhé.';
      }else if(channel==='instagram'||channel==='carousel'){
        hook='Lật lại một trang lưu bút, tự nhiên muốn gặp cả lớp.';
        cta='Chọn một tấm ảnh cũ, viết lời mời trên Momevia rồi gửi vào nhóm lớp nhé!';
      }else if(channel==='tiktok'||channel==='reels'){
        hook='Nhớ bạn cùng bàn không?';
        cta='Mở Momevia, viết thiệp họp lớp và rủ bạn ấy về cùng nhé!';
      }
    }
  }
  return {channel,hook,cta,focus,specificPurpose:!!intent,discreet:quiet,language:s.language,industry:s.industry,
    audience:s.audience||recipient||'người nhận (đề xuất)',goal:s.goal||'gợi ý tạo thiệp',
    tone:s.tone||'gần gũi',seconds:s.seconds,people:s.people,face:s.face,budgetVnd:s.budgetVnd,
    deadline:s.deadline||item.eventDate,resources:s.resources,state:'xem trước',campaign:s.campaign,variant,
    suggested:suggest(item.title,s.templates),
    source:item.id,subject:clipText(item.title,180),ai:'Mẫu nội bộ',copyVersion:1};
}
export function script(d){
  if(socialChannel(d.channel))return postBody(d);
  const theme='Góc khai thác “'+d.subject+'”. ';
  const focus=d.focus||'một chi tiết gắn với người nhận';
  const discreet=d.discreet??(d.specificPurpose&&condolence(titleWords(d.subject)));
  const story=(d.variant%2?'Kể ngược từ lúc mở thiệp về ':'Bắt đầu với ')+focus+'. ';
  const industry=d.industry?' Chọn ví dụ gần với ngành '+d.industry+'.':'';
  if(d.channel==='shorts'){
    const sec=d.seconds;
    const hidden=d.face===false?' Chỉ dùng hình minh họa và màn hình, không lộ mặt.':'';
    const cost=d.budgetVnd===0?' Dùng tư liệu sẵn có, không thuê ngoài.':'';
    const hands=d.people===0?' Dùng ảnh tĩnh, không cần người xuất hiện.':
      d.people===1?' Một người tự dựng trên điện thoại.':d.people>1?' Chia việc viết lời và dựng hình.':'';
    const note=hidden+hands+cost+industry;
    if(sec===0)return theme+'Nháp ảnh tĩnh về '+focus+'. Chưa dựng video khi thời lượng bằng 0.'+note;
    if(sec>0&&sec<5)return theme+'0–'+sec+'s Một khung thiệp về '+focus+'.'+note;
    const cut=sec>=5?[Math.max(1,Math.floor(sec*.2)),Math.floor(sec*.7),sec]:null;
    const time=i=>cut?(i===0?0:cut[i-1])+'–'+cut[i]+'s ':'';
    if(discreet)return theme+time(0)+'Mở bằng một hình ảnh tĩnh. '+time(1)+'Hiện đôi lời thăm hỏi. '+time(2)+'Để gia đình xem riêng.'+note;
    const intro='Đặt câu hỏi về ';
    const edit=d.people===0||phrase('ảnh tĩnh|không quay')(words(d.resources))?
      'Đặt lời nhắn lên ảnh thiệp. ':'Quay màn hình khi viết lời nhắn. ';
    return theme+time(0)+(d.variant%2?'Hé lộ thiệp hoàn chỉnh về ':intro)+focus+'. '+
      time(1)+edit+time(2)+'Hiện QR để mở thiệp.'+note;
  }
  if(discreet){
    if(d.channel==='design')return theme+'Dùng khoảng trắng, chữ dễ đọc và hình ảnh đã được gia đình đồng ý. Dành cho lời nhắn riêng.';
    if(d.channel==='development')return theme+'Kiểm tra chế độ xem riêng và quyền người nhận. Không gợi ý đăng công khai.';
    return theme+'Gửi riêng một lời thăm hỏi chân thành. Chỉ nhắc kỷ niệm khi gia đình sẵn lòng lắng nghe.';
  }
  if(d.channel==='design')return theme+story+'Phác hai bố cục, một bản dùng hình chính và một bản ưu tiên chữ. Kiểm độ đọc của tên và khoảng trống quanh QR trên điện thoại.'+industry;
  if(d.channel==='development')return theme+story+'Đề xuất chưa phát hành · thử gợi ý câu mở theo dịp trong bản mẫu. Kiểm tra khi bỏ qua gợi ý, lời viết tay vẫn còn.'+industry;
  return theme+story+'Nháp chung, có thể chọn kênh và sửa lời sau.'+industry;
}
export function evidenceText(item,now){
  if(!item)return 'Chưa có nguồn hoặc đã hết hạn. Có thể bổ sung ghi chú, chưa kết luận xu hướng.';
  const stamp=t=>validStamp(t)?new Date(t).toISOString().slice(0,16)+' UTC':'không rõ';
  const elapsed=validStamp(item.collected)&&validStamp(now)?now-item.collected:null;
  const age=elapsed==null?'':elapsed<0?' (sau thời điểm đối chiếu)':' ('+Math.floor(elapsed/3600000)+' giờ trước)';
  const kind={search:'Tìm kiếm',manual:'Đội gửi',season:'Lịch dịp',social:'Tín hiệu xã hội'}[item.kind]??'Tham khảo';
  return [kind+' · '+(item.source||'chưa rõ nguồn')+' · '+(item.region||'chưa rõ vùng')+' · '+(item.scope||'chưa rõ phạm vi'),
    item.title, item.url||(item.id!=null?'Tham chiếu nội bộ '+item.id:''),
    'Mốc nguồn '+stamp(item.published)+' · Thu '+stamp(item.collected)+age+'.',
    item.daysUntil===0?'Dịp hôm nay.':item.daysUntil>0?'Còn '+item.daysUntil+' ngày.':'',
    item.stale?'Dữ liệu cũ, cần làm mới.':'',
    item.firstMetric!=null?'Lần đầu · '+item.firstMetric+' '+(item.firstUnit??'chưa rõ đơn vị')+' · '+stamp(item.collected):'',
    item.metric!=null?(item.metricAt!=null?'Gần nhất':'Số đã lưu')+' · '+item.metric+' '+(item.unit??'chưa rõ đơn vị')+
      ' · '+stamp(item.metricAt)+'. Chưa suy ra tăng trưởng.':''].filter(Boolean).join('\n');
}
export function render(d,item,s,now,deep=false){
  const fit=d.assessment??{value:null,parts:[]};
  const assessed=validStamp(fit.at)?'Chấm lúc '+new Date(fit.at).toISOString()+(fit.algorithm?' · '+fit.algorithm:''):'Thiếu căn cứ lịch sử. Có thể tính lại.';
  const snapshot=fit.confidence&&validStamp(fit.at);
  const coverage=Number.isFinite(fit.coverage)?' · bao phủ '+fit.coverage+'% trọng số.':' · chưa lưu độ bao phủ.';
  const limit=!item?'':item.source==='manual'?
    'Đội gửi mô tả, chưa xác minh bài gốc hoặc đọc liên kết.':
    item.source==='calendar'?'Lịch do nhóm nhập, chưa phản ánh nhu cầu.':
    'Chưa đủ căn cứ kết luận mức lan truyền hay tăng trưởng.';
  const resources=[d.seconds!=null?d.seconds+' giây':'',d.people!=null?d.people+' người':'',d.face===false?'không lộ mặt':'',
    d.budgetVnd!=null?Number(d.budgetVnd).toLocaleString('vi-VN')+' đồng':'',d.resources].filter(Boolean);
  const post=d.copyVersion===1&&socialChannel(d.channel);
  const heading=[d.state?.toUpperCase()||'BẢN CŨ',post?labels[d.channel]:d.channel,d.ai].filter(Boolean).join(' · ');
  const copy=d.copy??d.generated??(d.channel&&d.subject?script(d):'');
  const notes=post?production(d):'';
  return [heading,
    (snapshot?'Nguồn khi chấm · ':'Thông tin nguồn khi mở · ')+evidenceText(item,snapshot?fit.at:now),limit,
    confidenceText(fit.confidence,deep),
    'Phù hợp '+(Number.isFinite(fit.value)?fit.value+'/100':'Chưa đánh giá')+coverage,
    deep||!d.assessment?assessed:'',
    deep&&Array.isArray(fit.parts)?fit.parts.filter(p=>p?.label&&Number.isFinite(p.value)).map(p=>
      p.label+' '+p.value+'/100'+(p.w==null?'':' · trọng số '+p.w)+(p.basis?' ('+p.basis+')':'')).join('\n'):'',
    deep&&d.context?.origin?'Thông số · '+Object.entries(d.context.origin).map(([k,v])=>k+' từ '+v).join(', '):'',
    d.audience?'Giả thuyết · Dùng chủ đề làm lý do gửi thiệp cá nhân hóa. Đối tượng '+d.audience+'.':'',
    d.subject&&!item?'Chủ đề đã lưu · '+d.subject:'',
    d.language&&!/^vi(?:-|$)/i.test(d.language)?'Ngôn ngữ đích '+d.language+'. Mẫu tiếng Việt, chưa dịch. Có thể sửa từng phần.':'',
    [d.goal?'Mục tiêu '+d.goal:'',d.tone?'Giọng '+d.tone:''].filter(Boolean).join(' · '),
    ...(post?['Chủ đề “'+d.subject+'”','Nội dung đăng · '+(notes?'Caption':'bài viết'),postText(d),
      notes?'Ghi chú sản xuất\n'+notes:'']: [d.hook?'Mở · '+d.hook:'',copy,d.cta?'CTA · '+d.cta:'']),
    'Nguồn lực · '+(resources.join(', ')||'chưa chốt')+' · Hạn '+(d.deadline||'chưa chốt'),
    d.suggested?'Mẫu trong danh mục nhóm · '+d.suggested:d.context?.values?.templates?.length?
      'Chưa tìm được mẫu phù hợp. Có thể tiếp tục không dùng mẫu.':'',
    deep&&item?(snapshot?'Tuổi nguồn tính tại lúc chấm.':'Tuổi nguồn tính tại lúc mở bản.'):'',
    d.note?'Kết quả tự ghi · '+d.note:''].filter(Boolean).join('\n');
}
