// Presentation only: a published document and its authored coordinates never change.
export function fittedPage({width,authoredWidth,authoredHeight,viewportHeight,stageTop,chromeAfter=0,bottomInset=32}){
 const scale=Math.max(.01,width/authoredWidth);
 return {scale,height:Math.max(96,Math.min(authoredHeight*scale,viewportHeight-Math.max(0,stageTop)-chromeAfter-bottomInset))};
}
export function bodyFit({width,height,contentHeight}){
 const scale=Math.min(1,height/Math.max(1,contentHeight));
 return {scale,left:width*(1-scale)/2};
}
// Break only long prose at word boundaries. Forms and widgets keep one live node.
export function prosePages(text, limit = 320, { graphemes = false } = {}) {
 const original = String(text || '');
 if (original.length <= limit) return [original];
 const units = graphemes ? Array.from(new Intl.Segmenter().segment(original), ({segment}) => segment) : original;
 const asText = part => typeof part === 'string' ? part : part.join('');
 const pages = [];
 let offset = 0;
 while (units.length - offset > limit) {
  const next = offset + limit;
  const space = units.lastIndexOf(' ', next - 1);
  const end = space - offset >= limit / 2 ? space + 1 : next;
  pages.push(asText(units.slice(offset, end)));
  offset = end;
 }
 pages.push(asText(units.slice(offset)));
 return pages;
}
export function pageChunks(nodes, limit){
 const prose=nodes.flatMap(({model,node})=>model.type==='text'&&model.accessibility?.role!=='heading'?[node]
  :model.type==='interaction'&&(model.props.bodyBinding==='message'||model.props.appearance==='object-studio-v5')?[...node.querySelectorAll('.gift-drive-reveal-body')]:[]);
  const entries=prose.filter(node=>node.textContent.length>(limit || Number(node.dataset?.studioProse||620)))
  .map(node=>({node,pages:prosePages(node.textContent, limit || Number(node.dataset?.studioProse||320))}));
 return {entries,count:Math.max(1,...entries.map(e=>e.pages.length))};
}
