// Đọc cả dấu cũ theo ID ghi chú lẫn dấu mới theo đại diện URL của nhóm.
// Với bản cũ chưa có ánh xạ, giữ nguyên cách đối chiếu cả kỳ.
export function recentQuery(c){
  return {sql:`SELECT DISTINCT CASE WHEN r.source='manual' AND r.url IS NOT NULL THEN
      CAST((SELECT MIN(id) FROM evidence WHERE g=r.g AND source='manual' AND url=r.url) AS TEXT)
      ELSE x.source_id END AS source_id
    FROM exposure x LEFT JOIN evidence r ON r.g=x.g AND r.id=CAST(x.source_id AS INTEGER)
    JOIN groups t ON x.g=t.g
    LEFT JOIN exposure_parts m ON m.g=x.g AND m.period=x.period AND m.source_id=x.source_id
    WHERE x.g=? AND x.at>? AND x.period<>? AND
    (CASE WHEN m.delivery_id IS NOT NULL THEN EXISTS(
      SELECT 1 FROM deliveries d WHERE d.id=m.delivery_id AND d.g=x.g AND d.topic=t.topic
        AND d.state NOT IN ('cancelled','blocked') AND d.schedule='calendar'
        AND x.period='calendar-'||d.kind||'-'||d.period)
    ELSE EXISTS(SELECT 1 FROM deliveries d WHERE d.g=x.g AND d.schedule='calendar' AND d.topic=t.topic
        AND d.state NOT IN ('cancelled','blocked') AND x.period='calendar-'||d.kind||'-'||d.period) END)`,
    params:[c.g,c.now-c.s.dedupHours*3600000,c.key??'']};
}
export function available(c){
  const recent=recentQuery(c);
  return {sql:`CAST(CASE WHEN e.source='manual' AND e.url IS NOT NULL THEN
    (SELECT min(id) FROM evidence WHERE g=e.g AND source='manual' AND url=e.url)
    ELSE e.id END AS TEXT) NOT IN (${recent.sql})`,params:recent.params};
}
