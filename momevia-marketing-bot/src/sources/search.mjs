import {all} from '../store.mjs';

// Thứ tự, cột và điều kiện SQL do list dựng từ các mẫu nội bộ.
// Từ tìm kiếm đã chuẩn hóa, mọi giá trị người dùng đều được truyền qua tham số.
const pageSize=200;
export async function findEvidence(db,where,args,priority,term,identity){
  const filters=where.join(' AND ')+(term?' AND instr(e.search,?)>0':'');
  const params=term?[...args,term]:args;
  const ordered=' ORDER BY '+priority+' e.collected DESC,e.id DESC LIMIT ';
  const order=ordered+pageSize;
  const select='SELECT e.*, '+identity;
  const normal=select+' FROM evidence e WHERE '+filters+order;
  if(!term||Array.from(term).length<3)return all(db,normal,...params);

  // Chỉ chọn ứng viên, luôn kiểm lại đúng nhóm và chuỗi con bằng điều kiện gốc.
  // Lấy các đoạn 3 ký tự ở hai đầu và giữa tránh phải so vị trí tất cả ký tự
  // trong các bài của nhóm khác. Cùng đuôi nhóm chỉ làm tăng số ứng viên.
  const text=Array.from(term),group=Array.from(args[0]??'');
  const quote=value=>'"'+value.replaceAll('"','""')+'"';
  const offsets=[0,Math.floor((text.length-3)/2),text.length-3];
  const parts=[...new Set(offsets.map(k=>text.slice(k,k+3).join('')))];
  const probe='search:('+parts.map(quote).join(' AND ')+')'+
    (group.length>=3?' AND group_tail:'+quote(group.slice(-3).join('')):'');
  try{
    // Chỉ chạy một lần MATCH. Trường hợp nhiều ứng viên vẫn xét toàn bộ kho
    // của nhóm theo thứ tự gần nhất rồi lọc trước khi giới hạn.
    return await all(db,`WITH hits AS MATERIALIZED (
        SELECT count(*) AS n,json_group_array(rowid) AS ids FROM
          (SELECT rowid FROM evidence_substring WHERE evidence_substring MATCH ?
            LIMIT CASE WHEN EXISTS(SELECT 1 FROM evidence_substring WHERE evidence_substring MATCH ?)
              THEN ${pageSize+1} ELSE 0 END)
      )
      SELECT * FROM (
        ${select} FROM json_each((SELECT ids FROM hits)) h CROSS JOIN evidence e ON e.id=h.value
        WHERE ${filters}${ordered}
          CASE WHEN (SELECT n FROM hits)>${pageSize} THEN 0 ELSE ${pageSize} END
      )
      UNION ALL SELECT * FROM (
        ${select} FROM evidence e WHERE ${filters}${ordered}
          CASE WHEN (SELECT n FROM hits)>${pageSize} THEN ${pageSize} ELSE 0 END
      )`,'search:'+quote(term),probe,...params,...params);
  }catch(error){
    // Các bản sao chưa nâng cấp vẫn có thể tìm bằng truy vấn gốc.
    if(!/no such table: (?:main\.)?evidence_substring\b|no such module: fts5\b|no such column: group_tail\b/i.test(error.message))throw error;
    return all(db,normal,...params);
  }
}
