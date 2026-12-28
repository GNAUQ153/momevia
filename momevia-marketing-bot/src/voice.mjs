// Giọng văn chỉ điều chỉnh phần đề xuất. Giữ mục đích, đối tượng và chỉ dẫn
// sản xuất độc lập. Không biến tên phong cách thành một yêu cầu gọi AI.
const styleRules=[
  ['brief',/ (?:ngắn gọn|ngan gon|súc tích|suc tich|tối giản|toi gian|cô đọng|co dong) /u],
  ['warm',/ (?:ấm áp|am ap|nhẹ nhàng|nhe nhang|chân thành|chan thanh|tình cảm|tinh cam|sâu lắng|sau lang) /u],
  ['playful',/ (?:vui nhộn|vui nhon|hài hước|hai huoc|dí dỏm|di dom|tinh nghịch|tinh nghich) /u],
];
export function voice(tone){
  if(!tone||tone==='gần gũi')return '';
  const text=' '+tone.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
  for(const [key,re] of styleRules){
    const hit=re.exec(text);
    if(hit&&!/(?:^| )(?:không|khong|tránh|tranh|đừng|dung|bớt|bot)$/.test(text.slice(0,hit.index)))return key;
  }
  return '';
}
// Câu gửi người nhận tách khỏi ghi chú sản xuất như tên khách, ngày hẹn,
// bố cục hay cách cắt video. Không tự điền tên, địa điểm hoặc ngày cụ thể.
export function opening(style,context,alt,original,recipient){
  const {action,event}=context??{};
  const formal=style==='formal';
  if(action==='invite'){
    if(formal)return 'Trân trọng kính mời '+(recipient||'quý vị')+' tham dự '+event+'.';
    if(style==='brief')return alt?'Bạn sẽ đến '+event+' chứ?':'Hẹn bạn tại '+event+' nhé!';
    if(style==='warm')return alt?'Bạn dành chút thời gian đến '+event+' cùng mình nhé?':
      'Sẽ thật vui nếu có bạn ở '+event+' lần này.';
    if(style==='playful')return alt?'Ai sẽ là người đầu tiên nhận lời đến '+event+' nhỉ?':
      'Bạn đoán ai cũng được mời đến '+event+' này?';
  }
  if(action==='thanks'){
    if(formal)return 'Trân trọng cảm ơn '+(recipient||'quý vị')+' đã góp phần làm nên '+event+'.';
    if(style==='brief')return alt?'Cảm ơn bạn đã cùng góp sức!':'Cảm ơn bạn đã góp sức cho '+event+'.';
    if(style==='warm')return alt?'Có một điều mình muốn cảm ơn bạn sau '+event+'.':
      'Sau '+event+', mình muốn dành riêng vài dòng cảm ơn bạn.';
    if(style==='playful')return alt?'Đố bạn biết ai vừa nhận được một lời cảm ơn?':
      'Một tràng pháo tay cho bạn, và một lời cảm ơn sau '+event+'!';
  }
  if(action==='celebrate'){
    if(formal)return 'Trân trọng gửi lời chúc mừng '+event+' đến '+(recipient||'bạn')+'.';
    if(style==='brief')return alt?'Mừng '+event+' nhé!':'Chúc mừng '+event+'!';
    if(style==='warm')return alt?'Bạn muốn cùng ai lưu lại kỷ niệm '+event+' này?':
      'Mừng '+event+' của bạn. Mong bạn luôn có những người thân yêu bên cạnh.';
    if(style==='playful')return alt?'Nếu được đặt tên cho ngày '+event+' này, bạn chọn tên gì?':
      'Mừng '+event+'! Bạn đoán xem trong thiệp còn gì nữa?';
  }
  if(formal)return 'Trân trọng gửi '+(recipient||'quý vị')+' đôi dòng nhân dịp này.';
  if(style==='brief')return alt?'Điều gì đáng nhớ nhất?':original;
  if(style==='warm')return alt?'Kỷ niệm nào bạn muốn giữ lại trong tấm thiệp này?':
    'Nếu có thể ngồi bên nhau lúc này, bạn muốn nói điều gì?';
  if(style==='playful')return alt?'Bạn chọn bật mí ngay hay chờ người ấy mở thiệp?':
    'Nếu tấm thiệp biết nói, nó sẽ bật mí điều gì đầu tiên?';
  return original;
}
export function socialCopy(d,focus,formal){
  const style=formal?'formal':voice(d.tone);
  if(!style)return '';
  const facebook=d.channel==='facebook';
  const first=d.variant%2?'Khép lại bằng ':'Mở bằng ';
  const close=facebook?' Đặt liên kết thiệp ở dòng riêng.':'';
  if(style==='brief')return first+focus+'. Một câu nhắn, một lời mời phản hồi.'+close;
  if(style==='warm')return first+focus+'. Nhắc một chi tiết cả hai cùng nhớ rồi viết lời nhắn như khi ngồi cạnh nhau.'+close;
  if(style==='playful')return first+focus+'. Cho người đọc đoán chi tiết tiếp theo trước khi mở thiệp.'+close;
  return first+focus+'. '+(facebook?'Viết lời gửi đích danh và nêu rõ lý do liên hệ.':'Điều gì khiến lời nhắn ấy đáng nhớ?')+close;
}
