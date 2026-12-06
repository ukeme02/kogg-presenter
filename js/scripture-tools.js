/* Small pure helpers for scripture navigation and saved references. */
(function (scope) {
  'use strict';
  const valid = r => r && [r.bookIdx,r.ch,r.vFrom,r.vTo].every(Number.isInteger) && r.bookIdx >= 0 && r.ch > 0 && r.vFrom > 0 && r.vTo >= r.vFrom;
  const same = (a,b) => valid(a?.r) && valid(b?.r) && a.translation === b.translation && ['bookIdx','ch','vFrom','vTo'].every(k => a.r[k] === b.r[k]);
  const bookKey=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]/gu,'');
  function bookMatches(books,query,aliases={}) {
    const key=bookKey(query);
    if(!key)return [];
    const alias=Object.hasOwn(aliases,key)?bookKey(aliases[key]):'';
    const entries=books.map(book=>({book,names:[bookKey(book.name),bookKey(book.standard)]}));
    const exact=entries.find(({names})=>names.includes(key)||alias&&names.includes(alias));
    if(exact)return [exact.book];
    const prefix=entries.filter(({names})=>names.some(name=>name.startsWith(key)));
    const matches=prefix.length?prefix:entries.filter(({names})=>names.some(name=>name.includes(key)));
    return matches.slice(0,6).map(({book})=>book);
  }
  function referenceParts(value) {
    const match=String(value||'').trim().match(/^([1-3]?\s?[\p{L}\p{M}.'’\s]+?)\s*(?:(\d+)(?:\s*[:.]\s*(\d*)|\s+(\d+))?(?:\s*[-–—]\s*(\d+))?)?$/u);
    if(!match)return null;
    const number=part=>part?Number(part):null;
    return {name:match[1].trim(),chapter:number(match[2]),verse:number(match[3]||match[4]),end:number(match[5])};
  }
  function bibleData(data) {
    return !!data && Array.isArray(data.books) && data.books.length === 66 && data.books.every((b,i) =>
      b && typeof b.name === 'string' && Array.isArray(b.chapters) &&
      (data.metadata?.scope === 'NT' && i < 39 ? b.chapters.length === 0 : b.chapters.length > 0 && b.chapters.every(c => Array.isArray(c) && c.length && c.every(v => typeof v === 'string'))));
  }
  function nextBook(books,index,dir) {
    if(![1,-1].includes(dir))return -1;
    for(let i=index+dir;i>=0&&i<books.length;i+=dir)if(books[i]?.chapters?.length)return i;
    return -1;
  }
  function remember(history,entry,limit=100) {
    const items = Array.isArray(history) ? history.filter(e => valid(e?.r) && typeof e.translation === 'string') : [];
    return [entry,...items.filter(e => !same(e,entry))].slice(0,limit);
  }
  function forget(history,entry) {
    const items = Array.isArray(history) ? history.filter(e => valid(e?.r) && typeof e.translation === 'string') : [];
    return items.filter(e => !same(e,entry));
  }
  function adjacent(books,r,dir) {
    if (!valid(r) || !books[r.bookIdx]?.chapters[r.ch-1] || ![1,-1].includes(dir)) return null;
    let b=r.bookIdx,c=r.ch,v=dir>0?r.vTo:r.vFrom;
    for(let guard=0;guard<400;guard++) {
      v+=dir;
      if (v<1) { c--; if(c<1){b=nextBook(books,b,-1);if(b<0)return null;c=books[b].chapters.length;}v=books[b].chapters[c-1].length; }
      if(v>books[b].chapters[c-1].length){c++;v=1;if(c>books[b].chapters.length){b=nextBook(books,b,1);c=1;if(b<0)return null;}}
      if(books[b].chapters[c-1][v-1]?.trim())return {bookIdx:b,ch:c,vFrom:v,vTo:v};
    }
    return null;
  }
  function passage(data,r) {
    if(!valid(r))return '';
    const chapter=data?.books?.[r.bookIdx]?.chapters?.[r.ch-1];
    if(!chapter)return '';
    const lines=[];
    for(let v=r.vFrom;v<=Math.min(r.vTo,chapter.length);v++)if(chapter[v-1]?.trim())lines.push(v+' '+chapter[v-1]);
    return lines.join('\n');
  }
  const api={valid,same,remember,forget,adjacent,passage,bibleData,nextBook,bookKey,bookMatches,referenceParts};
  if(typeof module!=='undefined')module.exports=api;else scope.KOGGScripture=api;
})(typeof window!=='undefined'?window:globalThis);
