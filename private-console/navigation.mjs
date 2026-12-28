import { createAdminSections } from '../web/js/app/admin-sections.js';
import vi from '../web/assets/locales/vi.json' with {type:'json'};
import en from '../web/assets/locales/en.json' with {type:'json'};
import { escapeHtml } from '../web/js/shared/locale.js';

const sections = new Map(createAdminSections({}).map(({ href, labelKey }) => [href,labelKey]));
sections.set('/admin','admin.workspace.overview');
sections.set('/admin/journey','journey.title');
const groups = [
  ['business',['card-plan','vouchers','plan-orders']],
  ['people',['accounts','support','privacy','reports']],
  ['studio',['gifts','studio-catalog','studio-resources','featured']],
  ['activity',['journey','operations','audit']],
];

export function navigation(english) {
  const text = key => escapeHtml((english ? en[key] : vi[key]) ?? vi[key]);
  const link = href => '<a href="' + href + '">' + text(sections.get(href)) + '</a>';
  const rows = groups.map(([name,ids])=>'<h2>'+text('admin.workspace.'+name)+'</h2>'+
    ids.map(id=>'/admin/'+id).filter(href=>sections.has(href)).map(link).join('')).join('');
  return '<aside id="destinations"><input type="search" autocomplete="off" aria-label="' +
    text('admin.palette.open') + '" placeholder="' + text('admin.palette.open') +
    ' · Ctrl K">' + link('/admin') + rows + '</aside>';
}
