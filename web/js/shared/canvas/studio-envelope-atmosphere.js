const petals = ['#DFA0B1','#EFC2CB','#F4DED9','#E8B1BC'];
const bright = ['#FF82BA','#E7C8F5','#C3DCFF','#F5E6BB'];
const celebrations = ['#CE678C','#EAA4B7','#E9C87D','#FFF8E4'];
const festive = ['#A92E39','#E2C17C','#71936A','#FFF7DD'];
const confetti = accent => [accent,'#E3C38B','#E8A4C1','#FFF4E6'];
const snow = ['#FFFFFF'];

const profiles = Object.freeze({
  'birthday-dinner': {
    base: '#FCF6F7', backdrop: 'gingham', fall: 'petal', fallColors: petals, burstColors: celebrations,
    ink: '#C91559', record: '#FCF7E7', frame: '#FCF7E7', mix: 'BIRTHDAY MIX',
    recordTitle: 'Birthday Dinner', recipientLabel: true, film: 'bow',
  },
  'disco-birthday': {
    base: '#221E28', backdrop: 'spotlight', fall: 'confetti', fallColors: confetti('#FF8FC4'), burstColors: bright,
    ink: '#30302D', record: '#F4F3EF', frame: '#F4F3EF', mix: 'SIDE A',
    recordTitle: 'A little mixtape', cassette: true, film: 'camera',
  },
  'liquid-chrome': {
    base: '#E1D6EB', backdrop: 'wash', fall: 'confetti', fallColors: confetti('#83518B'), burstColors: bright,
    ink: '#854C80', record: '#E4D9EB', frame: '#E0D7E8', mix: 'CHROME MIX',
    recordTitle: 'Liquid Chrome', recipientLabel: true, film: 'film',
  },
  'christmas-classic': {
    base: '#F6F0E5', backdrop: 'wash', fall: 'snow', fallColors: snow, burstColors: festive,
    ink: '#143D21', record: '#E9E0BF', frame: '#F5F1E8', mix: 'SIDE A',
    recordTitle: 'Christmas Classic', film: 'film',
  },
  'christmas-bow': {
    base: '#F9F8F7', backdrop: 'wash', fall: 'snow', fallColors: snow, burstColors: festive,
    ink: '#B91E30', record: '#E8C68B', frame: '#FAF4ED', mix: 'SIDE A',
    recordTitle: 'Christmas Bow', film: 'film',
  },
  'graduation-pink': {
    base: '#FAE8EF', backdrop: 'wash', fall: 'confetti', fallColors: confetti('#BD476F'), burstColors: celebrations,
    ink: '#B94E75', record: '#F6E9B0', frame: '#F3E5A7', mix: 'SIDE A',
    recordTitle: 'Graduation Pink', film: 'film',
  },
  'graduation-cap': {
    base: '#F8F8F8', backdrop: 'wash', fall: 'confetti', fallColors: confetti('#A32230'), burstColors: celebrations,
    ink: '#9B1F2D', record: '#E3D5CD', frame: '#F3F0EA', mix: 'SIDE A',
    recordTitle: 'Graduation Cap', film: 'film',
  },
});

export const STUDIO_ATMOSPHERES = Object.keys(profiles);
export const studioAtmosphere = id => Object.hasOwn(profiles, id) ? profiles[id] : undefined;
