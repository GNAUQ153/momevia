import { circle, detail, joint, paper, sticker } from './stationery-stickers.js';

const disc = (x, y, radius, fill) => paper(circle(x, y, radius), fill);
const blades = (count, x, y, shape, fill) => Array.from({ length: count }, (_, i) =>
  ({ ...paper(shape, fill), transform: `rotate(${i * 360 / count} ${x} ${y})` }));

export const keepsakeStickers = [
  sticker('vinyl-deck', ['vintage', 'meetup'], '#c98174', '#efbe73', [
    paper('M13 25Q13 21 18 21H82Q88 21 88 27V75Q88 80 82 80H18Q13 80 13 75Z'),
    ...joint('record', disc(44,49,23,'#394451'), detail('M27 47Q29 37 37 34M53 65Q60 60 61 54','#849397'),
      disc(44,49,8,'accent'), detail('M41 45L45 44','paper')),
    disc(44,49,2,'paper'), detail('M75 33V53L62 63','ink',4), disc(75,33,5,'accent'),
    paper('M58 62L63 57L68 62L63 67Z','paper'), detail('M19 73H29','accent',3),
  ], 'vinyl-deck', 2),
  sticker('table-fan', ['vintage', 'meetup'], '#78a9a1', '#e7bc7a', [
    paper('M46 58H54L58 79H42Z'), paper('M33 79Q50 72 67 79L71 86H29Z'),
    disc(50,41,29,'paper'),
    ...joint('fan-blades', ...blades(3,50,41,'M50 41Q38 29 45 20Q51 13 61 23Q64 32 50 41Z','color')),
    disc(50,41,5,'accent'), detail(circle(50,41,25),'ink',1.3),
  ], 'table-fan', 3),
  sticker('meadow-mill', ['vintage', 'graduation'], '#ce8675', '#e5c282', [
    paper('M37 42H60L68 84H29Z','paper'), paper('M30 43L48 23L66 43Z'),
    paper('M42 84V69Q48 60 54 69V84Z','accent'), detail('M24 85H74'),
    ...joint('sails', ...blades(4,48,42,'M48 42L49 13L57 15L55 34L50 34L50 42Z','accent')),
    disc(48,42,4,'color'),
  ], 'meadow-mill', 2),
  sticker('kitchen-clock', ['vintage', 'meetup'], '#86b9af', '#c87068', [
    disc(50,50,35,'color'), disc(50,50,29,'paper'),
    detail('M50 24V29M76 50H71M50 76V71M24 50H29'), detail('M50 50L38 44','ink',4),
    ...joint('clock-hand', detail('M50 54V29','accent',3)), disc(50,50,3,'accent'),
  ], 'kitchen-clock', 1),
  sticker('nursery-rocker', ['birthday', 'christmas'], '#d59a75', '#86afa5', [
    ...joint('rocker', paper('M25 52Q16 46 13 52Q14 62 25 64Z','accent'),
      paper('M24 49Q35 43 50 48L60 30L64 19L70 24L76 21L76 31L85 39L80 45L69 42L63 57L64 72H57L52 61H39L31 72H24L29 56Z'),
      paper('M36 46Q44 43 53 47L50 56H38Z','accent'), disc(72,33,1.8,'ink'),
      detail('M16 70Q48 91 83 69','ink',5), detail('M17 69Q48 87 82 68','accent',3)),
  ], 'nursery-rocker', 3),
  sticker('harbour-sailboat', ['meetup', 'graduation'], '#60999d', '#db947a', [
    ...joint('hull', detail('M48 64V17','ink',2.7), paper('M45 20L22 54H45Z','paper'),
      paper('M52 25V54H75Z','accent'), paper('M19 59H81L69 72H31Z'), detail('M29 63H69','paper')),
    detail('M13 77Q22 72 32 77T51 77T71 77T89 77','color',2.8),
  ], 'harbour-sailboat', 2),
  sticker('little-jellyfish', ['kawaii', 'meetup'], '#d49ab3', '#9c9ecf', [
    disc(22,50,3,'paper'), disc(74,26,4,'paper'), disc(81,39,2,'accent'),
    ...joint('jelly', detail('M36 55Q31 65 37 72Q40 78 35 82M48 54Q43 65 50 73Q55 81 49 85M59 54Q56 64 62 69Q67 76 62 80','accent',3),
      paper('M25 53Q26 24 48 24Q70 23 73 52Q70 61 63 56Q56 62 50 57Q43 63 37 56Q29 61 25 53Z'),
      detail('M33 42Q35 34 42 32','paper',3), disc(44,48,1.5,'ink'), disc(58,48,1.5,'ink')),
  ], 'little-jellyfish', 2),
  sticker('cloud-balloon', ['birthday', 'graduation'], '#ce837a', '#e7b76f', [
    paper('M8 68Q9 62 15 62Q19 49 28 59Q37 57 39 68Z','paper'),
    ...joint('basket-flight', detail('M43 57L48 71M63 57L57 71'),
      paper('M31 34Q30 14 52 13Q74 12 75 33Q75 47 61 59H44Q32 46 31 34Z'),
      paper('M50 14Q38 32 49 58H56Q66 33 55 14Z','accent'),
      paper('M45 69H61L59 80H47Z','accent'), detail('M48 73H58')),
    paper('M68 83Q69 75 75 76Q79 68 85 74Q92 74 93 83Z','paper'),
  ], 'cloud-balloon', 2),
  sticker('garden-wren', ['vintage', 'meetup'], '#b98b66', '#e5bd83', [
    detail('M14 75Q45 71 84 77M67 74L77 66','ink',3), detail('M43 65V73M53 65V73'),
    ...joint('tail-feathers', paper('M56 54L81 34L78 46L86 41L76 57L58 62Z','accent')),
    paper('M22 46Q22 32 35 32Q48 32 49 44L65 54Q66 67 49 68Q32 70 25 56Z'),
    paper('M23 45L13 49L24 51Z','accent'), disc(32,42,2,'ink'),
    paper('M38 48Q49 45 58 57Q46 62 38 48Z','accent'),
  ], 'garden-wren', 3),
  sticker('listening-bunny', ['kawaii', 'birthday'], '#ebc7ae', '#d9909a', [
    paper('M34 48Q17 19 25 15Q34 10 43 44Z'),
    ...joint('listening-ear', paper('M52 46Q49 15 62 11Q74 11 62 47Z'),
      detail('M58 39Q59 23 63 19','accent',3)),
    paper('M22 62Q22 39 47 37Q73 34 80 58Q86 79 60 85Q28 91 22 69Z'),
    disc(39,59,2,'ink'), disc(62,58,2,'ink'), paper('M46 64Q50 61 54 64L50 68Z','accent'),
    detail('M50 68Q48 73 44 70M50 68Q53 73 57 69'),
  ], 'listening-bunny', 3),
  sticker('evening-firefly', ['kawaii', 'meetup'], '#e8bd70', '#98c6bb', [
    paper('M45 50Q17 53 17 36Q20 25 34 34ZM50 47Q47 19 61 19Q74 24 59 44Z','accent'),
    paper('M42 45Q53 37 67 53Q78 68 65 75Q51 77 42 61Z','#59635a'),
    ...joint('firefly-light', paper('M52 64Q62 65 69 58Q78 72 66 78Q56 81 52 64Z','color')),
    disc(42,46,9,'accent'), detail('M38 39L32 28M44 37L43 25'),
  ], 'evening-firefly', 3),
  sticker('coast-light', ['vintage', 'graduation'], '#cb8075', '#edc678', [
    ...joint('light-beam', { ...paper('M55 35L87 21V48Z','accent'), cut: false, stroke: 'none' }),
    paper('M35 44H55L63 83H26Z','paper'), paper('M32 59L58 54L60 64L30 70Z'),
    paper('M33 29H57V44H33Z','accent'), detail('M38 31V41M51 31V41'),
    paper('M29 29L45 16L61 29Z'), paper('M29 43H61V48H29Z'), detail('M19 84H72','ink',3),
  ], 'coast-light', 3),
  sticker('glass-wind-chime', ['vintage', 'meetup'], '#90bbb7', '#d89787', [
    detail('M50 10V24'),
    ...joint('chime-tag', detail('M50 44V65'), paper('M44 62L58 65L54 85L41 81Z','accent'),
      detail('M46 76L53 70','paper')),
    paper('M24 48Q24 23 48 22Q74 20 76 48Q51 59 24 48Z'),
    detail('M30 46Q48 53 69 46M33 39Q34 32 41 29','paper'),
  ], 'glass-wind-chime', 3),
  sticker('railway-signal', ['vintage', 'graduation'], '#7a9d96', '#ca776e', [
    paper('M44 26H54V81H44Z'), paper('M36 81H61L66 87H31Z'), detail('M47 59V73','paper'),
    ...joint('signal-arm', paper('M46 33H82L77 39L82 45H46Z','accent'),
      paper('M64 34H69V44H64Z','paper')), disc(49,39,5,'color'), disc(49,39,2,'ink'),
  ], 'railway-signal', 2),
  sticker('cosmos-pot', ['vintage', 'graduation'], '#d994a6', '#84aa8e', [
    ...joint('flower-stem', detail('M49 68Q53 48 49 32','#628878',3),
      paper('M51 56Q37 57 32 44Q46 44 51 56ZM51 51Q56 39 67 39Q63 50 51 51Z','accent'),
      ...blades(6,49,31,'M49 33Q36 25 41 18Q50 12 52 27Z','color'), disc(49,31,5,'#e7bd72')),
    paper('M30 63H70L65 84H35Z','#c78d74'), paper('M28 60H72V67H28Z','accent'), detail('M39 72L41 79','paper'),
  ], 'cosmos-pot', 3),
  sticker('rubber-stamp', ['vintage', 'graduation'], '#8aa9a0', '#ca8b75', [
    paper('M14 76L65 70L86 76L35 85Z','paper'), detail('M43 78L59 76','accent'),
    ...joint('stamp-block', paper('M40 52Q44 44 41 36Q33 28 39 21Q48 11 59 18Q69 25 59 36Q55 44 60 52Z'),
      paper('M29 50Q49 46 71 50V60H29Z','accent'), paper('M29 59H71V65H29Z','#514450')),
  ], 'rubber-stamp', 2),
  sticker('cinema-projector', ['vintage', 'meetup'], '#829bac', '#d9b882', [
    paper('M71 52L85 45V68L71 62Z','accent'), paper('M23 43H71V72H23Z'),
    detail('M37 72L31 83M59 72L66 83','ink',4), detail('M30 58H43M30 63H43','paper'),
    disc(60,32,12,'accent'), disc(60,32,5,'paper'),
    ...joint('film-reel', disc(33,32,17,'accent'), disc(33,23,4,'paper'), disc(25,36,4,'paper'), disc(40,37,4,'paper')),
    disc(33,32,2,'ink'),
  ], 'cinema-projector', 3),
  sticker('pearl-oyster', ['vintage', 'birthday'], '#c999b0', '#e0b2b4', [
    ...joint('oyster-lid', paper('M50 60Q20 58 19 42Q15 35 23 32Q22 23 32 23Q36 14 44 20Q53 10 60 19Q69 14 73 23Q85 25 81 35Q91 49 50 60Z'),
      detail('M48 55L31 32M50 54L47 25M53 55L65 26M57 55L74 36','paper')),
    paper('M17 55Q50 68 84 54Q79 74 55 78Q35 80 17 55Z','accent'),
    disc(50,58,8,'paper'), detail('M47 56L49 54','#e6ccc2'),
  ], 'pearl-oyster', 2),
  sticker('surprise-parcel', ['birthday', 'christmas'], '#a5bdae', '#c67983', [
    paper('M24 53H77V82H24Z'), paper('M45 53H56V82H45Z','accent'),
    ...joint('parcel-lid', paper('M20 43H81V55H20Z'), paper('M45 43H56V55H45Z','accent'),
      paper('M50 43Q27 44 30 33Q34 22 50 40Q62 22 70 31Q78 42 50 43Z','accent'),
      detail('M37 34L45 39M64 33L56 39','paper')),
  ], 'surprise-parcel', 2),
  sticker('dial-radio', ['vintage', 'meetup'], '#88a9a0', '#dfb381', [
    detail('M27 31L70 13','ink',2.7), paper('M13 36Q13 30 20 30H80Q87 30 87 37V73Q87 80 80 80H20Q13 80 13 73Z'),
    paper('M22 38H77V51H22Z','paper'), detail('M30 41V44M39 41V44M48 41V44M57 41V44M66 41V44'),
    ...joint('tuner', detail('M37 39V49','#b55759',2.7)),
    detail('M24 60H54M24 65H54M24 70H54','ink'), disc(72,65,8,'accent'), detail('M71 62L74 60'),
  ], 'dial-radio', 2),
  sticker('pressed-fern-bookmark', ['vintage', 'graduation'], '#a6bda0', '#d3a271', [
    paper('M28 19L65 13L76 79L58 72L43 85Z','paper'), disc(47,24,3,'accent'),
    detail('M47 23Q38 14 40 9M47 23Q49 14 56 12','accent'),
    paper('M53 65Q38 61 38 51Q50 52 53 65ZM53 56Q51 43 41 39Q38 50 53 56ZM53 50Q53 38 61 30Q67 42 53 50ZM54 61Q59 48 68 48Q65 58 54 61Z'),
    detail('M52 70L55 39','#547b68'),
  ]),
  sticker('berry-macaron', ['birthday', 'kawaii'], '#d694a0', '#9a5867', [
    paper('M17 59Q18 77 50 78Q81 78 84 56Z'),
    paper('M17 52Q28 48 40 52T62 51Q75 47 84 52V61Q74 68 64 62Q51 69 40 63Q25 69 17 61Z','paper'),
    paper('M16 51Q15 31 43 26Q71 21 83 42Q90 55 68 58Q34 65 16 51Z'),
    detail('M26 44Q33 35 43 34','paper',3), detail('M28 51L29 50M52 42L53 41M67 47L68 46','accent'),
  ]),
  sticker('striped-mittens', ['christmas', 'kawaii'], '#ae6573', '#e8bc86', [
    detail('M27 65Q35 88 49 72Q62 56 74 68','accent',2.6),
    paper('M18 57Q11 48 15 35Q19 22 29 26Q37 28 36 44Q43 35 47 42Q48 49 38 60Z'),
    paper('M19 55L40 57L38 68L18 65Z','accent'), detail('M19 40L33 42M17 47L31 49','paper',3),
    paper('M58 61Q46 52 49 46Q52 41 59 47Q57 29 66 27Q78 23 82 39Q87 53 78 63Z'),
    paper('M57 59L80 59L80 69L59 70Z','accent'), detail('M64 40L78 37M64 47L80 44','paper',3),
  ]),
  sticker('pocket-sketchbook', ['vintage', 'graduation'], '#729697', '#e2b275', [
    paper('M22 21L70 15L78 81L30 87Z','paper'), paper('M20 18L68 12L75 77L27 83Z'),
    detail('M30 19L37 80','accent',3), paper('M38 32L62 29L64 43L40 46Z','paper'),
    detail('M45 37L58 35'), paper('M57 79L64 78L66 89L61 86L58 90Z','accent'),
  ]),
  sticker('starlight-binoculars', ['graduation', 'vintage'], '#76899c', '#dcb980', [
    paper('M38 45H63V55H38Z','accent'), paper('M24 33Q29 25 37 31L44 60L17 64Z'),
    paper('M63 32Q71 25 76 33L84 64L56 61Z'), disc(30,64,15,'accent'), disc(70,64,15,'accent'),
    disc(30,64,10,'color'), disc(70,64,10,'color'), detail('M23 62L28 58M63 62L68 58','paper',3),
  ]),
  sticker('citrus-soda', ['meetup', 'birthday'], '#edae75', '#7eab96', [
    paper('M25 37H75L68 83H32Z','paper'), paper('M29 52Q39 47 50 52T71 51L66 79H34Z'),
    detail('M50 63L60 23L70 18','accent',3), disc(30,35,12,'color'),
    detail('M22 32L29 35L33 26M29 35L23 41M30 36L36 40','paper'),
    detail('M41 62L42 61M52 71L53 70M61 59L62 58','paper',3),
  ]),
  sticker('artist-palette', ['graduation', 'meetup'], '#ddb88d', '#7c9ca7', [
    paper('M15 52Q16 27 43 23Q68 18 81 35Q92 51 78 55Q63 54 63 66Q66 80 50 80Q21 81 15 58Z'),
    disc(29,46,5,'#c97e80'), disc(42,35,5,'#deae64'), disc(58,32,5,'#89aa93'), disc(70,40,5,'accent'),
    paper('M50 64L77 19L81 21L55 68Z','accent'), paper('M54 62Q61 69 53 74L44 78Q46 65 54 62Z','#81584d'),
  ]),
  sticker('berry-picnic-basket', ['meetup', 'vintage'], '#d7a575', '#be747e', [
    detail('M29 51Q29 14 49 15Q70 15 72 51','ink',5), detail('M29 51Q29 14 49 15Q70 15 72 51','color',3),
    paper('M15 48H85L75 79Q50 88 25 79Z'), detail('M25 60H77M28 69H74M34 52L39 78M51 52V80M68 52L62 78','accent'),
    paper('M18 47Q38 36 59 46L46 64L36 55L28 60Z','paper'), detail('M27 46L36 55M38 44L47 54M29 53L38 44','accent'),
  ]),
  sticker('crescent-barrette', ['y2k', 'birthday'], '#c5abd2', '#dbb878', [
    paper('M15 64Q40 36 78 32Q88 31 85 38Q64 60 23 70Q16 72 15 64Z','accent'),
    detail('M25 63Q47 46 76 39','paper',2.5), paper('M55 26Q41 32 46 44Q50 52 62 49Q54 62 42 57Q29 52 31 40Q34 26 48 25Z'),
    paper('M69 20L71 27L78 29L71 32L69 39L66 32L60 29L66 27Z','paper'),
  ]),
  sticker('folded-city-map', ['vintage', 'meetup'], '#9ebbaa', '#cc827b', [
    paper('M12 26L36 18L61 26L84 18L88 74L64 83L39 75L16 83Z','paper'),
    paper('M15 31L34 24L36 45L18 54ZM41 51L60 56L61 75L42 69ZM65 32L81 25L82 38L66 43Z'),
    detail('M17 68L28 55L47 59L57 42L77 36','accent',3), detail('M36 19L39 74M61 27L64 81','#a09584',1.5),
    paper('M61 35Q59 23 70 22Q80 22 78 33Q75 39 69 44Z','accent'), disc(69,30,3,'paper'),
  ]),
];
