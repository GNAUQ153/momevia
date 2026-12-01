import { stationeryEnvelopeSvg } from '../../shared/canvas/stationery-envelope.js';
import { stationeryArtworkUrl } from '../../shared/canvas/stationery-artwork.js';

let sequence = 0;

export function decorateStationeryEnvelope(node, props) {
  const markup = stationeryEnvelopeSvg(props, ++sequence, {
    linerUrl: stationeryArtworkUrl(props.stationeryLinerSource),
    sealUrl: stationeryArtworkUrl(props.stationerySealSource),
  });
  const art = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
  node.classList.add('gift-stationery-envelope');
  node.classList.toggle('is-open', props.stationeryOpen === true);
  node.classList.toggle('is-studio-envelope', art.classList.contains('gift-stationery-studio'));
  node.replaceChildren(document.importNode(art, true));
}

export async function playStationeryEnvelope(node, motion, signal, studio) {
  if (studio) return playStudioOpening(node, motion, signal, studio);
  if (!motion?.enabled() || signal.aborted) return;
  const front = node.querySelector('.gift-stationery-closed-flap');
  const back = node.querySelector('.gift-stationery-open-flap');
  const insert = node.querySelector('.gift-stationery-insert');
  const seal = node.querySelector('.gift-stationery-seal');
  const timing = { duration: 1320, fill: 'both' };
  await Promise.all([
    motion.run(front, [
      { transform: 'scaleY(1)', opacity: 1, offset: 0 },
      { transform: 'scaleY(.02)', opacity: 1, offset: .39 },
      { transform: 'scaleY(.02)', opacity: 0, offset: .4 },
      { transform: 'scaleY(.02)', opacity: 0, offset: 1 },
    ], timing, signal),
    motion.run(back, [
      { transform: 'scaleY(-.02)', opacity: 0, offset: 0 },
      { transform: 'scaleY(-.02)', opacity: 0, offset: .39 },
      { transform: 'scaleY(-.02)', opacity: 1, offset: .4 },
      { transform: 'scaleY(-1)', opacity: 1, offset: .71 },
      { transform: 'scaleY(-1)', opacity: 1, offset: 1 },
    ], timing, signal),
    motion.run(insert, [
      { transform: 'translateY(0)', offset: 0 },
      { transform: 'translateY(0)', offset: .49 },
      { transform: 'translateY(-74px)', offset: 1 },
    ], { ...timing, easing: 'ease-out' }, signal),
    motion.run(seal, [{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'both' }, signal),
  ]);
}


async function playStudioOpening(envelope, motion, signal, { pocket, lifts }) {
  if (!motion?.enabled() || signal.aborted) return;
  const front = envelope.querySelector('.gift-stationery-closed-flap');
  const back = envelope.querySelector('.gift-stationery-open-flap');
  const seal = envelope.querySelector('.gift-stationery-seal');
  const options = { duration: 1390, fill:'both', easing:'linear' };
  const maintain = { retain:true };
  const fold = (node, start, end, faces) => motion.run(node, [
    {transform:'perspective(1300px) rotateX(' + start + 'deg)', offset:0, opacity:faces[0]},
    {transform:'perspective(1300px) rotateX(' + (start + end) / 2 + 'deg)', offset:.28, opacity:faces[0]},
    {transform:'perspective(1300px) rotateX(' + (start + end) / 2 + 'deg)', offset:.281, opacity:faces[1]},
    {transform:'perspective(1300px) rotateX(' + end + 'deg)', offset:.604, opacity:faces[1]},
    {transform:'perspective(1300px) rotateX(' + end + 'deg)', offset:1, opacity:faces[1]},
  ], options, signal, undefined, maintain);
  const pockets = [
    {opacity:0, offset:0}, {opacity:0, offset:.278}, {opacity:1, offset:.281}, {opacity:1, offset:1},
  ];
  const delay = { card:430, music:510, album:580, video:650 };
  const items = lifts.map(({model,node}) => {
    const start = delay[model.props.stationeryItem] / options.duration;
    return motion.run(node, [
      {opacity:0,translate:'0 39%',offset:0},
      {opacity:0,translate:'0 39%',offset:start},
      {opacity:1,translate:'0 -6%',offset:start + .36},
      {opacity:1,translate:'0 0',offset:1},
    ], options, signal, undefined, maintain);
  });
  await Promise.all([
    fold(front,0,180,[1,0]), fold(back,-180,0,[0,1]),
    motion.run(seal,[{opacity:1},{opacity:0,translate:'0 12px',offset:.22},{opacity:0,translate:'0 12px'}], options, signal, undefined, maintain),
    motion.run(pocket,pockets,options,signal,undefined,maintain),
    ...items,
  ]);
}
