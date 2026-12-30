import {voice} from './voice.mjs';

export const labels={
  threads:'Threads',instagram:'Instagram · bài ảnh',carousel:'Instagram · carousel',
  reels:'Instagram · Reels',facebook:'Facebook',tiktok:'TikTok',
};
export const socialChannel=channel=>Object.hasOwn(labels,channel);
export const instagram=channel=>['instagram','carousel','reels'].includes(channel);
const video=d=>['reels','tiktok'].includes(d.channel);
const reunion=d=>/\b(?:họp lớp|hop lop|hội khóa|cựu học sinh)(?!\p{L})/iu.test(d.subject)
  &&!/cảm ơn|tri ân|chia buồn/iu.test(d.subject);
const teachers=d=>reunion(d)&&/thầy cô|giáo viên/iu.test(d.audience);
const formal=d=>/trang trọng|lịch sự|chuyên nghiệp/iu.test(d.tone);

// Câu đăng, lời thoại và chỉ dẫn sản xuất có vòng đời riêng. Tuyệt đối không
// ghép số đo RSS, URL nguồn hoặc một đoạn mô tả chưa kiểm chứng vào bài đăng.
export function postBody(d){
  const polite=formal(d);
  const style=voice(d.tone);
  if(d.discreet)return 'Mong những kỷ niệm đẹp sẽ ở lại, để gia đình luôn thấy mình có người bên cạnh.';
  const meeting=reunion(d);
  const detail=meeting?'chiếc bàn cũ cạnh cửa sổ':d.focus||'một kỷ niệm chỉ hai người nhớ';
  const alt=d.variant%2;
  if(d.channel==='threads'){
    if(meeting){
      if(teachers(d))return 'Để viết thiệp Momevia mời thầy cô về họp lớp, bạn sẽ kể lại kỷ niệm nào đầu tiên?';
      if(polite)return 'Một tấm thiệp Momevia có thể mở đầu bằng ký ức về lớp cũ. Thầy cô hay người bạn nào hiện lên đầu tiên trong ký ức của bạn?';
      return alt?'Mình muốn gửi một tấm thiệp Momevia cho người hay để dành chỗ ngồi bên cạnh. Bạn còn nhớ người đó không?':
        'Lời mời họp lớp của mình chỉ có một câu “Ê, về ngồi cùng bàn với tớ nhé!” Còn bạn, bạn sẽ nhắn ai đầu tiên?';
    }
    return 'Một tấm thiệp Momevia, '+detail+'. '+(polite?'Đâu là lời nhắn bạn muốn gửi?':
      style==='playful'?'Đố bạn đoán người ấy sẽ trả lời gì?':'Bạn sẽ viết thêm câu gì để người ấy biết ngay là bạn?');
  }
  if(d.channel==='facebook'){
    if(teachers(d))return 'Lật lại trang vở cũ, chúng em vẫn nhớ nét bút của thầy cô bên lề. Trong thiệp họp lớp Momevia, cả lớp có thể đặt lời tri ân bên cạnh giờ và nơi gặp lại để thầy cô tiện xem.';
    const story=meeting?(alt?'Có những cái tên chỉ cần nghe lại là cả lớp như đang ngồi bên nhau.':
      'Đôi khi, chỉ một tấm ảnh lớp cũ cũng đủ để nhớ tiếng trống tan trường và người từng ngồi cạnh mình.'):
      (alt?'Có những điều ta muốn đọc lại thật lâu. Chẳng hạn, ':'Thử nhắm mắt và nhớ lại ')+detail+'.';
    const benefit=meeting?'Trên thiệp mời họp lớp Momevia, lời nhắn thân quen nằm ngay cạnh giờ và địa điểm gặp. Ai mở thiệp cũng tìm lại được lịch hẹn mà không phải kéo ngược cả nhóm chat.':
      'Với Momevia, lời nhắn riêng và hình ảnh kỷ niệm nằm trên cùng một tấm thiệp. Người nhận có thể mở lại bằng đường dẫn mỗi khi muốn đọc.';
    return [story,benefit].join('\n\n');
  }
  if(teachers(d))return 'Từ những dòng phấn trắng đến tấm thiệp họp lớp Momevia, chúng em mong lại được nghe tiếng thầy cô gọi tên mình.';
  if(meeting)return polite?'Momevia cùng bạn gửi lời mời họp lớp, nối những kỷ niệm ngày ấy với ngày gặp lại.':
    video(d)?'Từ trang vở cũ đến tấm thiệp mời họp lớp trên Momevia. Hẹn nhau về nhé!':
    style==='playful'?'Điểm danh lớp mình nào! Có ai nhận ra nét chữ trên tấm thiệp họp lớp Momevia không?':
    'Ngày ấy mình chuyền tay nhau từng trang lưu bút. Lần này, mình gửi một tấm thiệp họp lớp qua Momevia.';
  return 'Một tấm thiệp Momevia gói lại '+detail+'. '+(polite?'Trân trọng gửi đến người nhận.':
    style==='brief'?'Gửi đi để còn nhớ.':'Để khi mở thiệp, người ấy biết bạn vẫn nhớ.');
}

function tags(d){
  if(d.discreet||!instagram(d.channel)&&d.channel!=='tiktok')return '';
  const event=reunion(d)?'#HopLop #LuuBut':/sinh nhật/iu.test(d.subject)?'#SinhNhat':
    /cưới/iu.test(d.subject)?'#ThiepCuoi':/tốt nghiệp/iu.test(d.subject)?'#TotNghiep':
    /mời/iu.test(d.subject)?'#ThiepMoi':'#LoiNhan';
  return '#Momevia #ThiepDienTu '+event;
}

// Dùng cùng phép ghép ở màn hình xem nháp và nút lấy nguyên văn.
export function postText(d){
  return [d.hook,d.copy??d.generated??postBody(d),d.cta,tags(d)].filter(Boolean).join('\n\n');
}

export function production(d){
  if(d.discreet)return 'Chỉ gửi riêng khi phù hợp với gia đình.';
  if(!instagram(d.channel)&&!video(d))return '';
  const meeting=reunion(d);
  const focus=meeting?'trang lưu bút và chiếc bàn học':d.focus||'lời nhắn viết tay trên thiệp';
  const image='Hình · Cận cảnh '+focus+'. Đặt thiệp trên nền giấy sáng, chừa khoảng trống cho lời nhắn.';
  const note=[
    d.face===false?'Không lộ mặt, chỉ dùng đồ vật và màn hình.':'',
    d.people===0?'Dùng ảnh tĩnh, không có người xuất hiện.':
      d.people===1?'Một người tự thực hiện.':d.people>1?'Chia việc viết lời và dựng hình cho '+d.people+' người.':'',
    d.budgetVnd===0?'0 đồng · dùng hình tự có và công cụ sẵn có.':'',
  ].filter(Boolean).join(' ');
  const invite=teachers(d)?'Kính mời thầy cô':meeting?'Hẹn gặp lại, lớp mình!':'Gửi bạn đôi lời';
  const message=teachers(d)?'Chúng em mong được gặp lại thầy cô.':meeting?'Ngồi cùng bàn như ngày xưa nhé?':'Mình vẫn nhớ khoảnh khắc này.';
  const screen=meeting?'Thiệp mời họp lớp':'Lời nhắn trên Momevia';
  if(d.channel==='instagram')return [image,note].filter(Boolean).join('\n');
  if(d.channel==='carousel')return [image,'Trang 1 · “'+invite+'” trên nền '+focus+'.',
    'Trang 2 · “'+message+'” trong thiệp Momevia.',
    'Trang 3 · '+(meeting?'Hiện ngày, giờ và nơi gặp sau khi đã chốt. ':'Hiện thiệp hoàn chỉnh. ')+d.cta,
    note].filter(Boolean).join('\n');
  const seconds=d.seconds??15;
  if(seconds===0)return [image,'Thời lượng 0 giây, chỉ giữ phương án ảnh tĩnh.',note].filter(Boolean).join('\n');
  const intro=teachers(d)?'Thầy cô còn nhớ lớp mình?':meeting?'Nhớ bạn cùng bàn không?':'Bạn còn nhớ không?';
  const close=teachers(d)?'Trân trọng kính mời!':meeting?'Về họp lớp nhé!':'Gửi thiệp nhé!';
  const a=Math.floor(seconds*.2),b=Math.floor(seconds*.7);
  const cut=d.people===0||/ảnh tĩnh|không quay/iu.test(d.resources)?'Ảnh tĩnh thiệp Momevia':'Ghi màn hình viết lời trên thiệp Momevia';
  const scenes=seconds<5?[[0,seconds,'Thiệp hoàn chỉnh',close,screen]]:[
    [0,a,(d.channel==='reels'?'Cận cảnh ':'Cắt nhanh vào ')+focus,intro,invite],
    [a,b,cut,message,screen],
    [b,seconds,'Mở thiệp hoàn chỉnh',close,meeting?'Gửi lời mời':'Gửi thiệp'],
  ];
  return [d.seconds==null?'Đề xuất 15 giây khi chưa chốt thời lượng.':'',
    ...scenes.map(([start,end,frame,line,text])=>start+'–'+end+'s · '+frame+'. Lời thoại “'+line+'” · Chữ trên màn hình “'+text+'”.'),
    'CTA · '+d.cta,note].filter(Boolean).join('\n');
}
