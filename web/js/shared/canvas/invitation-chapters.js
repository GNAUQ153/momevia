export const INVITATION_CHAPTERS = ['music','card','birthday-card','event','album','video','response'];
export const BIRTHDAY_WIDE_ROLES = ['paper','border','art','kicker','title','recipient','date','venue'];
const order = { music:0, card:1, 'birthday-card':1, event:2, album:3, video:4, response:5 };

export function invitationChapters(document) {
  return document.scenes.filter(scene => Object.hasOwn(order, scene.invitationChapter))
    .sort((first, second) => order[first.invitationChapter] - order[second.invitationChapter]);
}
