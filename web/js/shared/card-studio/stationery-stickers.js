// Papier découpé in the same 100 × 100 artboard as the original sticker sheet.
const paper = (d, fill = 'color') => ({ d, fill });
const detail = (d, stroke = 'ink', width = 2) => ({ d, fill: 'none', cut: false, stroke, width });
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const sticker = (id, themes, color, accent, parts, motion, defaultLoops = 1) =>
  ({ id, themes, color, accent, parts, ...(motion ? { motion, defaultLoops } : {}) });
const moving = (...parts) => parts.map(part => ({ ...part, moving: true }));
const joint = (name, ...parts) => parts.map(part => ({ ...part, moving: name }));

export { paper, detail, circle, sticker, joint };

export const stationeryStickers = [
  sticker('postcard', ['vintage', 'meetup'], '#f6e7ca', '#bd5560', [
    paper('M9 24L85 16L92 71L16 81Z'), detail('M51 29L56 69M63 48L80 46M64 54L81 52M66 60L78 59'),
    paper('M65 25L80 23L81 36L67 38Z', 'accent'), detail('M19 48Q27 34 35 46T47 40M20 55Q29 43 37 52', 'accent'),
  ]),
  sticker('fountain-pen', ['graduation', 'vintage'], '#385757', '#d8b36c', [
    paper('M28 60L64 17Q68 12 73 16L82 24Q85 28 80 34L45 75Z'),
    paper('M28 57L48 73L41 80L21 64Z', 'accent'), paper('M23 65L39 78L13 90L15 73Z', 'accent'),
    detail('M16 86L27 74M71 22L77 27L65 41', 'ink'), paper(circle(28,73,2), 'ink'),
  ]),
  sticker('keepsake-key', ['vintage', 'graduation'], '#e7c278', '#bd7860', [
    paper('M47 40L80 69L75 75L80 81L73 87L66 80L61 84L55 77L59 72L37 50Z'),
    paper('M52 29C56 39 48 52 36 54C22 58 10 48 12 35C10 22 20 14 32 16C43 14 51 19 52 29Z'),
    paper('M21 34C21 25 30 23 33 30C38 24 45 30 40 36L31 44Z', 'accent'), detail('M47 49L67 68', 'paper'),
  ]),
  sticker('tea-tin', ['meetup', 'vintage'], '#84a99a', '#f2dcad', [
    paper('M24 28Q50 22 76 28L74 80Q50 89 26 80Z'), paper('M22 23Q50 14 78 23L77 31Q51 39 23 31Z', 'accent'),
    paper('M29 43Q50 38 71 43L69 68Q50 74 31 68Z', 'paper'),
    paper('M40 62Q39 46 60 45Q62 61 40 62Z'), detail('M38 64L56 49'),
  ]),
  sticker('instant-camera', ['y2k', 'meetup'], '#b4d6ce', '#e7a193', [
    paper('M12 34Q12 29 18 29H28L34 21H54L59 29H82Q89 29 89 36V72Q89 78 82 78H18Q12 78 12 72Z'),
    paper('M13 48H88V68H13Z', 'accent'), paper(circle(52,54,17), 'paper'), paper(circle(52,54,11), '#394659'),
    detail('M46 51Q48 47 52 47', 'paper'), paper('M71 35H81V42H71Z', 'paper'),
  ]),
  sticker('theatre-ticket', ['meetup', 'birthday'], '#ebb69f', '#983e50', [
    paper('M12 37L78 17L82 30Q74 35 83 42L88 55Q80 58 89 65L91 70L25 90L20 76Q29 71 18 65L15 55Q23 48 14 45Z'),
    detail('M62 26L77 73', 'accent', 2), detail('M22 40L54 30M32 76L64 66', 'accent'),
    paper('M41 44L46 49L53 48L50 55L53 61L45 60L40 65L39 57L33 53L40 51Z', 'accent'),
  ]),
  sticker('strawberry-tart', ['birthday', 'meetup'], '#d66d69', '#e2b06c', [
    paper('M12 57Q50 44 88 57L77 77Q50 87 24 77Z', 'accent'),
    paper('M12 56Q15 46 27 48Q35 41 43 46Q53 39 62 45Q75 41 88 54Q82 67 70 61Q59 69 49 62Q38 68 29 62Q18 65 12 56Z', 'paper'),
    paper('M33 42Q24 22 44 23Q54 14 64 25Q75 34 51 52Q40 52 33 42Z'),
    paper('M42 26L36 18L47 21L51 13L55 21L65 19L58 28Z', '#688967'),
    detail('M38 33L39 36M48 37L49 40M57 31L56 34', 'paper'), detail('M29 69L31 75M42 70L43 79M58 70V78M71 68L69 75'),
  ]),
  sticker('lemon-slice', ['meetup', 'birthday'], '#efd06c', '#739369', [
    paper('M16 61Q24 33 62 32L84 33Q80 64 57 77Q33 89 16 67Z'),
    paper('M22 60Q44 38 78 37Q66 65 43 75Q28 77 22 60Z', 'paper'),
    paper('M29 60L47 49L39 69ZM45 69L51 47L62 43L57 60ZM62 56L66 42L73 40Z'),
    paper('M56 29Q56 13 81 14Q76 31 56 29Z', 'accent'), detail('M54 30L73 19'),
  ]),
  sticker('croissant', ['vintage', 'meetup'], '#e3ac73', '#b6784c', [
    paper('M12 46Q8 63 26 72L40 68L57 70L73 64Q90 51 85 32Q78 40 69 40Q57 27 44 33Q30 33 23 45Q19 49 12 46Z'),
    paper('M32 38Q43 26 56 33L54 65Q45 74 35 66Z'), detail('M23 46Q32 48 34 61M60 36Q66 44 65 58M72 43Q78 47 76 54', 'accent', 3),
    detail('M38 39L45 35M16 55L20 61', 'paper'),
  ]),
  sticker('tulip-sprig', ['vintage', 'graduation'], '#dc8b97', '#70936f', [
    paper('M43 85Q55 66 54 40L58 40Q60 65 49 87Z', 'accent'),
    paper('M51 74Q28 76 20 54Q42 53 51 74ZM53 67Q59 48 80 50Q75 67 53 67Z', 'accent'),
    paper('M35 25L46 31L50 13L59 24L70 14L72 31Q71 49 57 49Q42 50 35 25Z'), detail('M46 32Q49 41 55 44'),
  ]),
  sticker('lily-valley', ['vintage', 'graduation'], '#fff4d7', '#81a88a', [
    paper('M24 86Q46 40 60 29Q67 23 78 27', 'none'), paper('M27 79Q13 55 27 37Q37 53 27 79ZM32 73Q49 51 61 51Q54 74 32 73Z', 'accent'),
    detail('M44 51Q54 34 61 43M57 34Q66 16 74 23', 'ink'),
    paper('M52 49Q54 36 63 40Q70 43 68 51L72 58Q67 62 63 57Q59 63 55 58L49 58Z'),
    paper('M67 29Q68 18 77 21Q83 23 82 31L86 37Q80 41 77 36Q72 41 69 37L64 37Z'),
  ]),
  sticker('paper-crane', ['graduation', 'vintage'], '#93b6be', '#dfb589', [
    paper('M10 45L41 48L57 17L58 46L83 27L77 48L91 45L80 55L64 57L49 75L37 59Z'),
    paper('M13 46L45 54L49 74L35 57Z', 'accent'), paper('M45 54L57 17L57 49Z', 'paper'), detail('M45 54L64 57L77 47M50 71L57 49'),
  ]),
  sticker('book-stack', ['graduation', 'vintage'], '#759b91', '#cc8994', [
    paper('M13 62L67 50L87 62L85 76L31 88L13 77Z'), paper('M30 72L86 60L85 73L30 85Z', 'paper'),
    paper('M16 45L66 34L84 44L83 57L32 69L16 59Z', 'accent'), paper('M30 54L82 43L82 54L31 66Z', 'paper'),
    paper('M13 30L67 18L84 30L82 42L30 53L13 43Z'), paper('M29 40L83 29L82 39L30 50Z', 'paper'),
    detail('M23 32L63 23M39 76L74 68', 'accent'),
  ]),
  sticker('cassette-tape', ['y2k', 'vintage'], '#bbabcf', '#eba485', [
    paper('M12 24H88Q91 24 91 28V72Q91 77 86 77H14Q9 77 9 72V29Q9 25 12 24Z'), paper('M17 31H83V57H17Z', 'paper'),
    paper('M26 41H74V52H26Z', 'accent'), paper(circle(31,46,7), 'paper'), paper(circle(69,46,7), 'paper'),
    paper(circle(31,46,2.5), 'ink'), paper(circle(69,46,2.5), 'ink'), detail('M26 75L31 64H69L74 75M41 36H59'),
  ]),
  sticker('seashell', ['meetup', 'vintage'], '#e9ad9e', '#bc7977', [
    paper('M45 79Q21 73 13 52Q10 42 19 40Q16 27 29 28Q33 15 44 21Q52 10 61 21Q74 15 78 30Q90 29 87 42Q94 53 83 62L58 80L58 85H43Z'),
    detail('M48 74Q31 55 24 40M50 72L37 28M53 71L52 24M56 72L68 27M58 74L80 43', 'accent', 2.5),
  ]),
  sticker('vintage-locket', ['vintage', 'birthday'], '#d8b775', '#b86475', [
    detail('M29 10L48 30L70 10', 'ink', 3), paper(circle(49,34,5)), paper('M49 83Q15 65 19 49Q23 31 40 37L49 43Q64 27 77 39Q96 57 49 83Z'),
    paper('M49 73Q28 60 28 50Q29 40 39 45L49 52Q62 38 70 46Q78 56 49 73Z', 'accent'), detail('M31 50Q32 46 36 47', 'paper'),
  ]),
  sticker('ink-bottle', ['graduation', 'vintage'], '#6579a0', '#d8ac74', [
    paper('M37 19H63V31H37Z', 'accent'), paper('M38 30H62V39L76 47Q80 49 80 55V77Q80 83 74 83H26Q20 83 20 77V55Q20 49 24 47L38 39Z'),
    paper('M24 54H76V74H24Z', 'paper'), paper('M50 56Q39 68 49 70Q61 70 50 56Z'), detail('M42 21V27M49 21V27M56 21V27M27 49L34 45', 'paper'),
  ]),
  sticker('moon-pin', ['y2k', 'birthday'], '#f2d38c', '#aba1d6', [
    paper('M61 15Q38 27 41 47Q46 70 77 65Q64 88 40 80Q14 72 17 47Q19 23 41 17Q51 13 61 15Z'),
    detail('M33 44Q30 55 36 61', 'paper', 3), paper('M74 19L77 30L87 34L77 38L73 49L70 38L60 34L70 30Z', 'accent'),
  ]),
  sticker('film-strip', ['y2k', 'meetup'], '#4a536b', '#e7ba9d', [
    paper('M15 25L79 16L86 75L22 84Z'), paper('M26 35L69 29L71 45L28 51ZM29 56L72 50L74 64L31 71Z', 'accent'),
    detail('M29 48L40 37L48 42L56 34L69 41M32 67L44 58L50 61L62 53L72 59', 'paper'),
    detail('M20 34L21 37M22 48L23 51M24 64L25 67M74 27L75 30M76 42L77 45M78 57L79 60', 'paper', 3),
  ]),
  sticker('lantern', ['meetup', 'vintage'], '#d98d80', '#eac785', [
    detail('M40 24Q39 7 51 8Q64 9 61 25', 'ink', 3), paper('M35 24H66L70 31H31Z', 'accent'),
    paper('M32 32Q10 51 33 69Q51 78 68 69Q89 50 69 32Z'), detail('M40 35Q29 51 41 68M59 34Q72 51 60 68M50 34V69', 'accent', 3),
    paper('M35 70H65L61 77H39Z', 'accent'), detail('M50 77V91M46 84V90M54 84V90', 'ink'),
  ]),
];

export const animatedStickers = [
  sticker('pinwheel', ['birthday', 'meetup'], '#e8a19c', '#8eb8ab', [
    paper('M47 40H52V89H47Z', '#d3ae83'),
    ...joint('rotor', ...[0, 90, 180, 270].flatMap(angle =>
      [paper('M50 41L24 18Q39 13 51 14Q58 24 50 41Z'), paper('M50 41Q52 23 51 14L61 25Q59 35 50 41Z', 'accent')]
        .map(part => ({ ...part, transform: `rotate(${angle} 50 41)` })))),
    paper(circle(50,41,4), 'paper'),
  ], 'pinwheel'),
  sticker('tea-steam', ['meetup', 'vintage'], '#87ac9e', '#b07855', [
    paper('M62 49Q86 40 84 56Q82 68 64 65L65 59Q77 62 78 54Q79 49 64 54Z'),
    paper('M20 46H68Q66 72 49 76Q29 78 23 62Z'), paper('M13 76Q49 70 80 75Q72 86 46 85Q21 84 13 76Z', 'paper'),
    detail('M25 50Q44 54 63 50', 'accent', 3),
    ...moving(detail('M34 39C22 29 44 26 33 16M49 37C38 28 59 22 51 12', 'accent', 3)),
  ], 'steam', 2),
  sticker('metronome', ['vintage', 'graduation'], '#b68164', '#dec282', [
    paper('M43 15H58L77 79Q78 83 73 84H28Q23 84 24 79Z'), paper('M47 24H54L68 67H34Z', '#f4e4c6'),
    detail('M45 35H54M43 44H56M41 54H59', 'accent'), ...moving(detail('M50 70V27', 'ink', 3), paper('M46 35H54V44H46Z', 'accent')),
    paper(circle(50,70,4), 'accent'), detail('M29 79H70'),
  ], 'pendulum', 3),
  sticker('candle-flame', ['birthday', 'christmas'], '#d593a6', '#edb75e', [
    paper('M34 46Q47 41 63 46L62 79Q49 86 34 79Z'), detail('M36 59L60 49M36 70L61 59M40 78L60 70', 'paper', 3),
    paper('M33 45Q46 38 63 44Q67 50 61 53Q56 50 55 58Q51 64 49 56V51Q40 54 33 48Z', 'paper'),
    detail('M49 46V34'), ...moving(paper('M49 38Q36 32 46 21Q51 17 51 9Q66 29 55 37Z', 'accent'), detail('M49 32L52 25', 'paper')),
  ], 'flame', 4),
  sticker('butterfly', ['graduation', 'vintage'], '#bfafdb', '#e9b08e', [
    ...moving(paper('M49 52Q34 17 16 25Q9 40 28 54Q11 57 24 71Q38 79 49 58ZM51 52Q66 17 84 25Q91 40 72 54Q89 57 76 71Q62 79 51 58Z'),
      paper('M40 49Q30 29 21 32Q19 40 40 49ZM60 49Q70 29 79 32Q81 40 60 49ZM39 59Q28 58 28 67Q32 71 39 59ZM61 59Q72 58 72 67Q68 71 61 59Z', 'accent')),
    paper('M48 43Q50 39 52 43L53 61L50 70L47 61Z', 'ink'), detail('M49 44Q47 33 42 31M51 44Q53 33 58 31'),
  ], 'wings', 3),
  sticker('music-box', ['birthday', 'vintage'], '#bd8496', '#e8c687', [
    paper('M19 46L59 35L78 47L75 73L36 84L18 70Z'), paper('M18 47L58 35L77 46L37 58Z', 'accent'), detail('M36 59V77M21 63L32 70M42 63L70 55'),
    paper(circle(74,59,4), 'ink'),
    ...joint('crank', detail('M74 59L83 55L83 45L88 43', 'ink', 3), paper('M85 40Q91 36 93 42Q94 46 88 48Q84 48 85 40Z', 'accent')),
    ...joint('note', paper('M38 37V23L48 20V26L41 28V37Q40 42 34 42Q29 39 33 37Z', 'accent')),
  ], 'melody', 2),
  sticker('instant-print', ['y2k', 'meetup'], '#afbbdb', '#cb818a', [
    paper('M18 23H32L37 15H55L61 22H81Q86 22 86 29V61H14V29Q14 23 18 23Z'),
    paper(circle(48,35,10), 'paper'), paper(circle(48,35,5), 'ink'), paper('M67 27H78V33H67Z', 'accent'),
    ...joint('sheet', paper('M25 54H74V85H25Z', 'paper'), { ...paper('M29 59H70V77H29Z', 'accent'), printWindow: true }),
    paper('M14 47H86V57H14Z'), detail('M23 54H77', 'ink', 3),
  ], 'print'),
  sticker('lucky-cat', ['birthday', 'meetup'], '#f4e4ca', '#bf706b', [
    paper('M27 55L23 26L39 34Q50 28 60 32L73 22L74 44Q82 57 72 65L77 78Q80 86 70 87H30Q21 86 25 77Z'),
    paper('M26 30L36 35L29 40ZM69 28L69 38L62 35Z', 'accent'), detail('M38 47Q41 43 44 47M53 46Q56 42 60 46M46 52Q49 58 54 51'),
    paper('M32 62Q51 68 67 59L65 66Q48 74 33 68Z', 'accent'), paper(circle(50,70,5), '#ecc473'),
    paper('M23 76Q16 71 20 61Q24 57 30 62L35 72Q30 81 23 76Z'),
    ...joint('paw', paper('M24 67Q18 66 16 59L13 48Q12 39 19 37Q27 35 29 44L30 55Q32 65 26 67Z'),
      paper('M18 49Q21 45 25 49Q27 55 22 56Q18 55 18 49Z', 'accent'), detail('M16 43L17 46M20 41L21 44M24 41L25 44', 'accent', 1.5)),
  ], 'wave', 3),
  sticker('hourglass', ['vintage', 'graduation'], '#95bec6', '#dda861', [
    paper('M29 23H71Q70 38 54 48Q51 50 54 52Q70 62 71 77H29Q30 62 46 52Q49 50 46 48Q30 38 29 23Z'),
    ...joint('upper-sand', { ...paper('M35 33Q50 31 65 33Q60 42 50 48Q40 42 35 33Z', 'accent'), cut: false, stroke: 'none' }),
    ...joint('sand-grains', { ...detail('M50 48V75', 'accent', 1.8), dash: '1.5 4.5' }),
    ...joint('lower-sand', { ...paper('M31 75Q50 75 69 75Q61 73 50 62Q39 73 31 75Z', 'accent'), cut: false, stroke: 'none' }),
    paper('M23 16H77V23H23ZM23 77H77V84H23Z', '#ac8167'), detail('M34 27L37 32M66 73L63 68', 'paper'),
  ], 'turn'),
  sticker('message-bottle', ['meetup', 'vintage'], '#a6ccbe', '#c69570', [
    ...moving(paper('M53 20L65 25L60 37Q63 43 60 50L48 77Q44 85 36 82L22 76Q15 72 18 66L31 39Q34 33 43 32Z'),
      paper('M55 14L69 20L65 28L51 22Z', 'accent'), paper('M32 48L48 44L53 49L43 71L27 72Z', 'paper'),
      detail('M34 54L45 51M32 60L43 57', 'accent'), detail('M25 62L31 48', 'paper')),
    detail('M12 82Q19 77 27 82T43 82Q50 77 58 82T74 82', '#628d9a', 3),
  ], 'bob', 2),
  sticker('typewriter', ['vintage', 'graduation'], '#83a8a2', '#d7a28e', [
    ...joint('carriage', paper('M26 17H70V46H26Z', 'paper'), detail('M32 24H61M32 30H55', 'accent'), paper('M17 38H79V44H17Z', 'ink')),
    paper('M25 44H75L86 71V82H14V71Z'), paper('M27 50H72L76 65H23Z', 'accent'),
    detail('M30 54H69M28 60H71M35 71H63', 'paper', 3),
  ], 'type', 2),
  sticker('pocket-compass', ['graduation', 'vintage'], '#dbba7e', '#b66369', [
    paper(circle(50,15,7)), paper(circle(50,15,3), 'paper'), paper(circle(50,54,33)), paper(circle(50,54,26), 'paper'),
    detail('M50 30V34M50 74V78M26 54H30M70 54H74'),
    ...joint('needle', paper('M50 54L58 33L55 55Z', 'accent'), paper('M50 54L43 74L46 54Z', '#758d9b')), paper(circle(50,54,3)),
  ], 'compass'),
  sticker('sewing-machine', ['vintage', 'meetup'], '#8eb9b0', '#d39b87', [
    paper('M17 69H83L87 79H14Z'), ...joint('sewing-needle', detail('M32 43V68', 'ink', 2), paper('M29 41H35V52H29Z', 'accent')),
    paper('M23 28Q23 23 31 23H63Q74 23 74 35V69H53V43Q53 37 45 37H38V46H23Z'),
    paper(circle(74,35,9), 'accent'), detail('M73 30V40M24 72H43', 'paper', 2),
  ], 'stitch', 4),
  sticker('door-knocker', ['vintage', 'meetup'], '#d9b97b', '#ab7964', [
    paper('M50 12L68 23V68L50 85L32 68V23Z', 'accent'), paper(circle(50,67,6)),
    ...joint('knocker', {d:'M50 32C78 32 79 73 50 75C21 73 22 32 50 32ZM50 40C32 40 32 66 50 67C68 66 68 40 50 40Z',fill:'color',cut:false}),
    paper('M40 29Q50 21 60 29V38H40Z'), detail('M45 31H55', 'paper'),
  ], 'knock', 2),
  sticker('desk-lamp', ['vintage', 'graduation'], '#7a9d96', '#f0ca80', [
    ...joint('lamplight', { ...paper('M62 47L81 44L93 73Q76 80 56 77Z', 'accent'), cut: false, stroke:'none' }),
    paper('M18 77H45L49 83H13Z'), detail('M31 76L23 47L52 25L65 36', 'ink', 4),
    paper(circle(23,47,4)), paper('M51 37L63 27L81 40L58 52Z'), detail('M60 48L78 40', 'accent', 3),
  ], 'lamp', 2),
  sticker('pouring-teapot', ['meetup', 'vintage'], '#b0b8cc', '#deaa84', [
    detail('M87 71Q98 68 93 77Q90 81 85 80'),
    paper('M64 70C64 65 88 65 89 70C89 75 65 75 64 70Z', 'accent'),
    ...joint('tea-stream', { ...detail('M68 38Q78 40 77 70', '#ad7047', 2.4), pathLength: 1, dash: '1 1' }),
    ...joint('tea-ripple', detail('M71 70Q77 72 83 70', 'paper', 1.3)),
    paper('M64 70Q76 76 89 70Q87 86 77 86Q67 86 64 70Z', 'paper'),
    ...joint('teapot', paper('M20 41Q4 35 9 52Q12 61 25 59L24 53Q14 53 14 47Q15 43 22 48Z'),
      paper('M22 36Q38 27 51 37L54 44L66 36L70 40L56 55Q53 67 36 68Q19 67 17 55L22 36Z'),
      paper('M22 37Q24 26 32 26L33 21H39L40 26Q48 26 50 37Z', 'accent'), detail('M24 48Q21 58 30 62', 'paper')),
  ], 'pour', 2),
  sticker('mail-flag', ['vintage', 'meetup'], '#8faebe', '#c76776', [
    paper('M48 65H56V87H48Z', '#bf957a'),
    paper('M23 43Q23 28 36 28Q49 28 49 43V65H23Z', '#564b52'),
    ...joint('mail-door', paper('M23 64V43Q23 29 36 29Q48 29 48 43V64Z'), detail('M29 42H40', 'paper', 2.5)),
    ...joint('mail-parcel', paper('M4 46L18 42L29 46V57L15 62L4 57Z', '#dcad79'),
      detail('M4 46L15 51L29 46M15 51V61'), paper('M10 44L14 43L25 47L22 49Z', 'paper')),
    paper('M36 27H72Q87 27 87 43V66H48V43Q48 29 36 27Z'),
    ...joint('flag', paper('M59 51V22H76V30H64V51Z', 'accent')), paper(circle(61,52,3.5), 'paper'),
  ], 'flag', 2),
  sticker('toast-pop', ['birthday', 'meetup'], '#a1bdad', '#deae79', [
    ...joint('toast', paper('M29 57V32Q18 23 28 18Q46 8 63 18Q74 23 65 32V57Z', 'accent'),
      paper('M34 49V29Q29 25 33 22Q47 16 60 23Q65 25 59 30V49Z', '#f6dbaa')),
    paper('M13 49Q14 41 24 41H69Q77 42 78 49V76H13Z'), detail('M23 46H67M19 78H26M65 78H72'),
    paper('M78 57H86V62H78Z', 'accent'), detail('M20 53V65', 'paper', 3),
  ], 'toast', 2),
  sticker('watering-can', ['graduation', 'meetup'], '#8cb0a1', '#d7a37e', [
    ...joint('watering-body', paper('M22 32Q7 21 7 36Q6 46 22 49L24 44Q12 42 12 35Q11 29 21 37Z'),
      paper('M19 34L42 29L49 40L61 29L66 33L53 51L54 56Q39 65 23 60Z'),
      paper('M60 28Q66 23 71 33L67 37Z', 'accent'), detail('M25 40L28 52', 'paper', 2.5)),
    ...joint('drops-near', detail('M67 34l1.3 2M71 36l1.5 2', '#658c9c', 2.6)),
    ...joint('drops-far', detail('M66 34l1.2 2M69 35l1.6 2', '#658c9c', 2.6)),
    ...joint('seedling', detail('M78 73Q79 65 76 59', '#527957', 2.8),
      paper('M77 65Q65 66 62 56Q73 55 77 65ZM78 62Q80 51 90 52Q89 62 78 62Z', '#8fb580')),
    paper('M64 72H91L87 87H69Z', 'accent'), paper('M62 69H93V74H62Z', '#dfaf86'),
  ], 'water', 3),
  sticker('piano-keys', ['birthday', 'y2k'], '#776578', '#dba5a8', [
    paper('M14 26Q14 21 20 21H80Q86 21 86 27V73Q86 79 80 79H19Q14 79 14 74Z'),
    paper('M20 42H80V71H20Z', 'paper'), detail('M32 43V70M44 43V70M56 43V70M68 43V70'),
    ...joint('piano-key', paper('M44 43H56V70H44Z', 'paper'), detail('M46 68H54', 'accent', 2)),
    paper('M29 41H35V57H29ZM41 41H47V57H41ZM65 41H71V57H65Z', 'ink'), detail('M22 32H45', 'accent', 3),
  ], 'piano', 2),
];
