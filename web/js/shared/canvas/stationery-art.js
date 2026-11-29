// Minh họa riêng cho từng mẫu. Mỗi nhóm nét được lưu cùng tài liệu thiệp.
const fill = (d, color) => ({ d, fill: color });
const stroke = (d, color, strokeWidth = 0.65) => ({ d, fill: 'none', stroke: color, strokeWidth });
const oval = (x, y, rx, ry = rx) => [
  'M', x - rx, y, 'a', rx, ry, 0, 1, 0, rx * 2, 0, 'a', rx, ry, 0, 1, 0, rx * -2, 0, 'Z',
].join(' ');
const dots = (points, size) => points.map(([x, y]) => oval(x, y, size)).join(' ');
const flourish = (x, y, size) => [
  'M', x - size, y, 'Q', x, y - size * .22, x, y - size, 'Q', x + size * .22, y, x + size, y,
  'Q', x, y + size * .22, x, y + size, 'Q', x - size * .22, y, x - size, y, 'Z',
].join(' ');
const rectangle = 'M0 0H100V100H0Z';
const ivory = '#FFF3DC';

// Nhà kính giữa tuyết, trông như một bản in nhiều lớp giấy.
const glasshouse = [
  fill('M0 0H100V64Q77 58 52 69T0 73Z', '#183749'),
  fill(oval(74, 21, 12), '#F6DDA8'),
  fill('M0 54Q19 47 39 63Q63 40 100 48V100H0Z', '#7EADB6'),
  fill('M0 74Q28 54 51 72T100 71V100H0Z', '#DFE7D9'),
  fill('M0 87Q24 78 43 84T100 82V100H0Z', '#F8F5E7'),
  fill('M7 68L16 45L25 68ZM16 69L24 52L33 70ZM78 67L88 45L97 68Z', '#2D655F'),
  fill('M28 75V51L50 35L72 51V75Z', '#F7D186'),
  stroke('M28 75V51L50 35L72 51V75ZM28 51H72M38 45V75M50 36V75M62 45V75M28 63H72', '#2C494C', 1.25),
  fill('M45 75V62H55V75Z', '#224955'),
  stroke('M38 80Q47 76 55 79T67 81M16 85Q27 81 33 82M74 87Q86 84 96 85', '#86A4A6', .7),
  fill(dots([[8,13],[19,25],[31,17],[42,28],[53,13],[64,32],[84,11],[90,32],[15,37],[4,43],[95,18],[34,31]], .57), '#FFF6E1'),
  fill(flourish(36, 10, 3.4) + flourish(89, 43, 2.2), '#FFF7E0'),
];

// Các quả châu sơn màu và dây treo dập ánh kim.
const ornaments = [
  fill(rectangle, '#173E38'),
  stroke('M12 0Q16 14 35 24Q51 11 69 24Q83 16 91 0M8 23Q30 3 57 11Q73 13 94 7M32 0V28M60 0V43M79 0V18', '#B6C3A5'),
  fill(oval(32, 53, 21) + 'M27 28H37V34H27Z', '#A52942'),
  fill(oval(61, 69, 21) + 'M56 45H66V51H56Z', '#DFAD56'),
  fill(oval(79, 35, 14) + 'M75 19H83V24H75Z', '#EFE4CD'),
  stroke('M12 52Q32 36 52 52M12 58Q32 74 51 58M41 64Q61 54 81 64M42 74Q61 84 80 74M66 34Q79 26 92 34M67 39Q79 47 91 39', ivory, .95),
  fill(flourish(32,52,8) + flourish(61,69,6) + flourish(79,35,4) + flourish(12,78,4) + flourish(94,62,4), ivory),
  fill(dots([[16,29],[35,21],[54,29],[93,14],[8,60],[23,83],[86,78],[75,89],[93,90],[4,43]], .75), '#D5AD74'),
  stroke('M4 94Q25 84 42 95M68 97Q84 80 100 87', '#789A76'),
];

// Bàn tiệc đêm. Các vòng in mô phỏng ánh đèn hắt lên mặt bàn.
const candlelight = [
  fill(rectangle, '#1E2945'),
  stroke('M11 83V50Q11 16 50 9Q89 16 89 50V83M16 83V51Q16 21 50 15Q84 21 84 51V83', '#7084A0'),
  fill('M0 82L100 70V100H0Z', '#95A7B6'),
  fill(oval(54, 79, 34, 12), '#C8BC95'),
  fill(oval(54, 78, 26, 7), '#52667B'),
  fill('M25 45H34V75H25ZM47 32H56V78H47ZM70 50H78V73H70Z', '#F5E8C7'),
  fill('M30 27Q18 42 30 43Q39 40 30 27ZM52 13Q40 29 52 31Q61 28 52 13ZM74 36Q65 47 74 49Q81 47 74 36Z', '#E6A548'),
  stroke('M30 43V47M52 30V34M74 48V52M29 59V70M51 46V64M73 61V68M18 88Q40 93 68 85', '#B49A69', .8),
  fill(flourish(75, 24, 6) + flourish(17, 48, 3) + flourish(85, 52, 2.8), '#FFE8B0'),
  fill(dots([[18,30],[26,17],[42,24],[62,20],[64,40],[85,34],[9,57],[91,67]], .55), '#FDF1DA'),
];

// Bưu ảnh minh họa phố nhộn nhịp, theo kiểu in lụa.
const winterStreet = [
  fill(rectangle, '#B93F42'),
  fill(oval(80, 20, 11), '#F8D394'),
  fill('M0 63Q30 49 48 63T100 59V100H0Z', '#E7BDA4'),
  fill('M5 48L20 35L36 48V81H5ZM52 39L65 27L81 39V86H52Z', '#EBC999'),
  fill('M6 47L20 34L38 48H32L20 41L10 49ZM50 39L65 25L83 39H76L65 31L55 40Z', '#FFF0D8'),
  fill('M13 54H19V61H13ZM24 54H30V61H24ZM16 67H24V81H16ZM58 45H64V52H58ZM70 45H76V52H70ZM63 62H72V85H63Z', '#6C3941'),
  fill('M34 70Q34 59 43 59Q52 59 52 70V89H34ZM39 88H47V97H39Z', '#195653'),
  stroke('M38 68H48M38 77H48M4 84Q20 83 30 88M54 92Q69 87 96 90', '#FAE7C4', .9),
  fill('M83 80L90 51L97 80Z M81 88L90 68L99 88Z', '#294F4A'),
  fill(dots([[7,19],[17,9],[28,21],[38,12],[49,25],[61,10],[91,33],[9,32],[42,41],[93,16],[97,43]], .69), '#FFF5E0'),
];

const diploma = [
  fill(rectangle, '#182A3E'),
  stroke('M7 91V47Q7 23 50 9Q93 23 93 47V91ZM13 87V49Q13 26 50 15Q87 26 87 49V87Z', '#A88B59', .8),
  fill(oval(50, 54, 25), '#365271'),
  fill('M21 50L50 36L79 50L50 64ZM32 57L50 66L68 57V66Q50 77 32 66Z', '#E8C881'),
  stroke('M24 50L50 40L75 50M69 55V73', '#FAE8B3', .9),
  fill('M67 73H71L73 80H65Z', '#D59154'),
  fill('M32 76L68 72Q73 72 74 77L75 82L34 87Q29 88 29 83Q29 78 32 76Z', '#F1E2C0'),
  fill('M50 74L57 73L59 85L55 90L52 85Z', '#9A4C4F'),
  fill(flourish(50, 24, 4) + flourish(20, 32, 3) + flourish(80, 32, 3), '#E6C27E'),
  stroke('M18 79Q21 87 34 91M82 79Q79 87 66 91', '#C29D63', .95),
];

const notebooks = [
  fill(rectangle, '#DCE1C5'),
  fill('M3 76L55 11L98 32L54 99Z', '#B8C3A3'),
  fill('M21 20L76 11L85 75L30 86Z', '#506C57'),
  fill('M26 23L72 16L79 71L33 80Z', '#F7E8C5'),
  fill('M16 35L65 40L60 94L10 88Z', '#FFF3D8'),
  fill('M19 40L61 45L57 76L15 72Z', '#799982'),
  fill('M16 70L29 54L41 68L51 58L58 74Z', '#335B55'),
  fill(oval(46, 52, 4), '#F6CC83'),
  fill('M23 34L48 36L46 42L21 39ZM56 78L75 70L77 76L58 84Z', '#B86753'),
  stroke('M39 29L65 25M43 34L65 30M22 79L50 82M22 83L43 85M70 36L75 59', '#9E805A'),
  fill(flourish(88, 22, 5) + flourish(81, 88, 4) + flourish(11, 16, 4), '#F6EDD2'),
];

// Bánh kem nét vẽ tự do, trên nền kẻ sọc như giấy gói tiệm bánh.
const wishCake = [
  fill(rectangle, '#F6CAD0'),
  fill('M0 0H9V100H0ZM19 0H28V100H19ZM39 0H48V100H39ZM58 0H67V100H58ZM78 0H87V100H78ZM97 0H100V100H97Z', '#FFDDE0'),
  fill(oval(50, 54, 36, 39), '#AF3554'),
  fill(oval(50, 55, 32, 35), '#D75A70'),
  fill('M30 50Q49 45 70 50V71Q50 77 30 71Z', '#F8CD9F'),
  fill('M28 53Q50 44 72 53V59Q69 68 63 61Q56 69 51 62Q44 68 39 61Q32 68 28 61Z', '#FFF2DF'),
  stroke('M35 68Q50 72 65 68M25 75Q50 83 75 75M46 80V84M54 80V84M37 85H63', '#F7D4AB', 1.5),
  fill('M39 41H43V53H39ZM48 38H52V52H48ZM57 41H61V53H57Z', '#743550'),
  fill('M41 32Q34 41 41 43Q47 41 41 32ZM50 27Q44 37 50 39Q56 37 50 27ZM59 32Q53 41 59 43Q65 41 59 32Z', '#FFE2A5'),
  fill(flourish(27, 36, 4) + flourish(75, 38, 4) + flourish(70, 24, 2.5) + flourish(20, 57, 2.8), '#FFEBD4'),
  fill(dots([[33,26],[24,46],[75,60],[76,69],[24,67],[35,47],[66,45]], .7), '#FFEDCC'),
];

const balloonPrint = [
  fill(rectangle, '#284D9E'),
  stroke('M2 88Q19 69 14 49T29 12M82 4Q73 20 88 35T100 56M72 88Q85 71 100 83', '#8AACE9'),
  fill('M10 35Q8 15 29 14Q47 15 46 35Q46 50 30 57Q13 50 10 35Z', '#F0CA6E'),
  fill('M51 30Q52 8 73 9Q92 11 90 32Q87 48 71 54Q53 48 51 30Z', '#E48285'),
  fill('M35 52Q34 31 55 31Q76 32 74 53Q72 70 54 78Q38 71 35 52Z', '#F0E6CB'),
  stroke('M20 27Q22 21 29 21M63 21Q65 16 74 16M45 45Q47 39 55 39', '#FFF4D4', 1.8),
  fill('M27 59L30 55L33 61ZM67 56L71 53L74 59ZM50 80L54 77L57 81Z', '#F5D78E'),
  stroke('M30 60Q35 72 26 83T40 100M70 58Q76 73 67 82T70 100M54 81Q46 87 52 100', '#F9DD94', .85),
  fill(flourish(14,65,5) + flourish(88,62,6) + flourish(7,17,4) + flourish(35,9,3) + flourish(93,20,3), '#FBDA7A'),
  fill(dots([[8,74],[83,82],[95,48],[53,17],[11,47],[21,58],[93,94],[17,9]], .74), '#E7C7C4'),
];

const bakery = [
  fill(rectangle, '#F4C997'),
  fill('M0 20Q18 4 33 23T63 20T100 18V0H0ZM0 93Q23 79 50 92T100 89V100H0Z', '#BD573F'),
  stroke('M4 88V42Q4 14 50 14Q96 14 96 42V88M9 88V43Q9 19 50 19Q91 19 91 43V88', '#FEECBA', .85),
  fill('M20 85H80V91H20ZM45 91H55V98H45Z', '#283E38'),
  fill('M26 66H74V85H26ZM35 53H65V66H35ZM42 44H58V54H42Z', '#E77B72'),
  fill('M25 65Q50 59 75 65V72Q68 77 62 71Q56 77 50 71Q44 77 38 71Q31 77 25 72ZM34 52Q50 47 66 52V57Q59 61 54 56Q49 60 43 56Q38 61 34 57Z', ivory),
  fill('M47 38Q47 33 50 35Q54 31 56 36Q56 41 50 45Q44 41 47 38Z', '#A94343'),
  stroke('M26 80H74M37 63H63M49 35Q47 31 51 29', '#A23F46', .75),
  fill(flourish(21,45,5) + flourish(80,48,5) + flourish(64,31,2.5) + flourish(35,34,3), '#FFF2C2'),
  fill(dots([[22,58],[78,60],[18,73],[81,73],[32,41],[70,39]], .65), '#874542'),
];

const zodiac = [
  fill(rectangle, '#1D2447'),
  fill(oval(50, 51, 34), '#333A67'),
  stroke('M50 8A43 43 0 1 1 50 94A43 43 0 1 1 50 8ZM50 13A38 38 0 1 1 50 89A38 38 0 1 1 50 13Z', '#AAA1C8', .65),
  fill('M54 27Q37 36 41 54Q45 71 64 71Q49 80 35 71Q20 61 27 44Q34 28 54 27Z', '#F5C980'),
  stroke('M47 61L56 49L68 46L75 35M44 38L51 33L59 36M18 61L26 68L33 82M68 73L78 67L86 72', '#CEB7D9', .6),
  fill(flourish(56,49,4) + flourish(68,46,5) + flourish(75,35,3) + flourish(59,36,3) + flourish(78,67,4) + flourish(33,82,3.2), '#F7E2A1'),
  fill(dots([[10,16],[19,28],[31,16],[40,21],[63,16],[86,25],[88,44],[93,55],[87,81],[70,91],[46,92],[24,90],[12,70],[9,45],[51,62],[49,35],[82,52],[40,80]], .66), '#F4DED4'),
  stroke('M50 2V10M50 92V100M0 51H9M91 51H100', '#D8AB75', 1),
];

const gardenPress = [
  fill(rectangle, '#E7E9D7'),
  fill('M19 79V45Q19 21 50 13Q81 21 81 45V79Z', '#F7EFDC'),
  stroke('M15 82V45Q15 18 50 9Q85 18 85 45V82ZM22 77V46Q22 24 50 17Q78 24 78 46V77Z', '#9D8F67', .65),
  stroke('M8 86Q18 55 39 35M14 74Q26 68 45 66M91 83Q76 57 58 43M85 74Q73 68 58 71M50 78V49', '#476551', .88),
  fill('M12 78Q5 66 16 60Q21 72 12 78ZM19 68Q22 54 32 56Q30 65 19 68ZM27 54Q20 43 33 36Q37 45 27 54ZM85 73Q87 58 78 56Q73 66 85 73ZM77 65Q67 65 64 55Q73 53 77 65ZM89 83Q81 78 78 86Q86 92 89 83Z', '#71896D'),
  fill('M36 37C28 33 31 26 38 30C37 21 47 19 48 29C54 21 61 27 55 35C66 36 61 46 53 44C54 52 44 55 42 46C35 51 27 45 36 37Z', '#B66B67'),
  fill('M58 47C51 41 57 35 63 41C63 34 72 34 72 41C79 37 83 45 77 49C82 56 72 60 69 54C62 62 55 56 58 47Z', '#E3AE9A'),
  fill(oval(45, 37, 3.75) + oval(68, 46, 2.75), '#966742'),
  stroke('M29 82Q50 96 71 82M36 84Q50 74 64 84', '#AA8461', 1),
  fill(dots([[19,34],[24,36],[16,39],[85,29],[88,34],[80,36],[9,55],[91,54],[45,63],[56,60]], .65), '#987C53'),
];

const keepsakes = [
  fill(rectangle, '#DCA79C'),
  stroke('M6 11Q39 0 65 17T100 24M0 87Q22 66 63 89T100 75M2 27Q28 5 46 11', '#F0C5AF', 1),
  fill('M19 27L57 16L67 68L29 79Z', '#943F42'),
  fill('M13 22L52 12L64 64L25 76Z M45 23L89 31L81 85L37 77Z', '#F9E7CD'),
  fill('M17 25L49 17L57 52L25 61Z M49 28L84 35L79 71L43 64Z', '#D99E78'),
  fill('M26 52L33 40L42 46L48 33L57 52L25 61Z', '#A4655E'),
  fill('M43 64L59 47L70 61L80 50L79 71Z', '#466C61'),
  fill(oval(74, 42, 5.2) + oval(35, 28, 4.3), '#F6D589'),
  fill('M34 16L48 14L47 20L33 21ZM73 28L86 30L85 35L71 33Z', '#E5B36F'),
  stroke('M30 66L47 61M51 71L76 76M24 80Q42 92 62 87', '#9B6058', .9),
  fill(flourish(13, 49, 4) + flourish(90, 54, 3.4) + flourish(71, 14, 4), '#FAE7B8'),
];

const moonGate = [
  fill(rectangle, '#172839'),
  fill('M14 89V50Q14 20 50 11Q86 20 86 50V89Z', '#354858'),
  stroke('M10 92V49Q10 19 50 6Q90 19 90 49V92ZM17 87V51Q17 24 50 15Q83 24 83 51V87Z', '#C6A676', .78),
  fill(oval(50, 43, 17), '#F4DCA4'),
  fill('M0 73Q21 49 48 68Q71 54 100 72V100H0Z', '#718584'),
  fill('M0 85Q22 79 45 84T100 81V100H0Z', '#243F49'),
  stroke('M25 79Q50 71 75 79M30 84H72M41 89H65M48 92H61', '#C7AA74', .83),
  fill('M4 82V65L17 58L30 65V82ZM70 82V67L82 60L94 67V82Z', '#253B45'),
  fill('M13 70H16V77H13ZM20 70H23V77H20ZM77 71H80V78H77ZM84 71H87V78H84Z', '#F4CE80'),
  fill(flourish(25,36,4.8) + flourish(71,30,3.2) + flourish(77,51,3.3) + dots([[35,22],[69,49],[22,54],[42,20],[65,22]], .58), '#E9DBAB'),
];

const brocade = [
  fill(rectangle, '#8D2333'),
  stroke('M0 17Q16 0 33 17T67 17T100 17M0 79Q16 62 33 79T67 79T100 79M0 88Q16 71 33 88T67 88T100 88M0 24Q16 7 33 24T67 24T100 24', '#B55150', .8),
  fill('M7 49Q16 20 50 20Q84 20 93 49Q84 80 50 80Q16 80 7 49Z', '#D19C56'),
  fill('M11 49Q20 24 50 24Q80 24 89 49Q80 76 50 76Q20 76 11 49Z', '#A83C43'),
  fill('M16 49Q25 28 50 28Q75 28 84 49Q75 72 50 72Q25 72 16 49Z', '#F0CD80'),
  stroke('M20 50Q34 59 45 55M80 50Q66 59 55 55M50 57V63M42 65Q50 69 58 65', '#92554C', .75),
  fill('M29 50C20 47 23 41 29 43C27 36 34 33 38 39C43 33 49 38 45 44C51 48 47 54 40 52C36 59 31 57 29 50ZM62 50C54 47 57 41 62 43C61 36 69 33 72 39C77 33 83 38 79 44C85 48 80 54 74 52C70 59 65 57 62 50Z', '#A43E42'),
  fill(oval(36, 46, 2.8) + oval(69, 46, 2.8), '#F0CC7B'),
  fill(flourish(50, 33, 3) + flourish(11, 31, 3.5) + flourish(89, 31, 3.5) + flourish(11, 68, 3.5) + flourish(89, 68, 3.5), '#E6C483'),
  fill(dots([[9,8],[27,14],[42,8],[59,12],[74,7],[90,12],[12,92],[36,90],[53,95],[76,92],[92,90]], .58), '#E4B87A'),
];

const design = (ground, ink, foil, paper, artwork) => ({ ground, ink, foil, paper, artwork });
export const stationeryDesigns = Object.freeze({
  'snowglobe-countdown': design('#142B3A', '#FFF5DF', '#ECD098', '#D4DBCD', glasshouse),
  'gift-box-carol': design('#183F36', '#FFF1D8', '#E9BC76', '#E5D2AF', ornaments),
  'north-star-dinner': design('#1B2540', '#FFF4DD', '#E8C488', '#A8B6C3', candlelight),
  'winter-postbox': design('#F3E1C5', '#6E2736', '#8E4546', '#FFF1CD', winterStreet),
  'tassel-lift': design('#172B40', '#F7EDDA', '#E2BC7F', '#DBCCA8', diploma),
  'yearbook-tribute': design('#F0E7D0', '#334D44', '#526551', '#FFF4DC', notebooks),
  'candle-wish-box': design('#F7DDDE', '#78213F', '#8F3B55', '#FFF0E4', wishCake),
  'balloon-quest': design('#24488B', '#FFF1C8', '#F4CD7C', '#EAC58A', balloonPrint),
  'surprise-cake': design('#F6DFB9', '#71362B', '#8B4C32', '#FFF0CD', bakery),
  'starlight-memory': design('#19233E', '#FFF1D9', '#E0AF78', '#B6ADD7', zodiac),
  'sealed-garden': design('#EBE9D8', '#354D3F', '#55694F', '#FCF7E6', gardenPress),
  'polaroid-love': design('#F3DED1', '#723B3D', '#8B4D4F', '#FFF0E0', keepsakes),
  'moonlit-promise': design('#172B38', '#FFF1D9', '#DCB77F', '#ADA98D', moonGate),
  'golden-blossom': design('#802636', '#FFF1CB', '#F1CB83', '#EDCF90', brocade),
});

export const stationeryArtwork = design => ({ paths: design.artwork.map(path => ({ ...path })) });

export function stationeryFrame({ foil }, category) {
  const edge = 'M1.5 1.5H98.5V98.5H1.5Z';
  const border = {
    christmas: 'M5 10V4H14M95 10V4H86M5 90V96H14M95 90V96H86',
    birthday: 'M5 8Q10 8 10 4Q10 8 15 8M85 8Q90 8 90 4Q90 8 95 8M5 92Q10 92 10 96Q10 92 15 92M85 92Q90 92 90 96Q90 92 95 92',
    graduation: 'M5 8V4H95V8M5 92V96H95V92M38 6H62M38 94H62',
    wedding: 'M5 10Q5 5 16 5M95 10Q95 5 84 5M5 90Q5 95 16 95M95 90Q95 95 84 95',
  };
  return { paths: [fill(rectangle, 'color'), stroke(edge, foil, .75), stroke(border[category], foil, 1)] };
}

export function stationeryPaper({ ground }, category) {
  const margins = {
    christmas: 'M4 4H96V96H4Z M5 13V5H13M87 5H95V13M5 87V95H13M87 95H95V87',
    birthday: 'M3 6Q6 6 6 3H94Q94 6 97 6V94Q94 94 94 97H6Q6 94 3 94Z',
    graduation: 'M3 5H97V95H3Z M3 10H97M3 90H97',
    wedding: 'M4 14Q4 4 14 4H86Q96 4 96 14V86Q96 96 86 96H14Q4 96 4 86Z',
  };
  return { paths: [fill(rectangle, 'color'), stroke(margins[category], ground, 1)] };
}
