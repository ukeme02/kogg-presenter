 /* Lightweight lyrics operations; no media or rendering dependencies. */
 (function(scope){
  'use strict';
  function parse(text){let pending='';const result=[];for(const raw of String(text||'').replace(/\r\n?/g,'\n').replace(/^(Verse\s*\d+|Chorus|Bridge|Pre[- ]Chorus|Intro|Outro|Tag)\s*:?[ \t]*$/gim,'[$1]').split(/\n[ \t]*\n+/)){
    const block=raw.trim();if(!block)continue;
    const lead=block.match(/^\[([^\]\n]+)\][ \t]*(?:\n|$)/);
    let current=lead?lead[1].trim():pending;
    const local=[];const buf=[];
    const flush=()=>{const t=buf.join('\n').trim();if(t)local.push({section:current,text:t});buf.length=0;};
    let tail=lead?current:null;   // a block that ends bare after its lead defers the heading
    for(const line of (lead?block.slice(lead[0].length):block).split('\n')){
      const hm=line.match(/^\[([^\]\n]+)\][ \t]*$/);
      if(hm){flush();current=hm[1].trim();tail=hm[1].trim();continue;}   // a heading defers to the next lines
      buf.push(line);
      if(line.trim())tail=null;
    }
    flush();
    result.push(...local);
    pending=tail!==null?tail:'';
  }return result;}

 function serialize(sections){return sections.map(s=>(s.section?'['+s.section+']\n':'')+s.text.trim()).filter(Boolean).join('\n\n');}
 function layout(value){return ['lower','transparent'].includes(value)?value:'full';}
 function ordered(song){const sections=parse(song.lyrics);const order=Array.isArray(song.order)&&song.order.length?song.order:sections.map((_,i)=>i);return order.filter(i=>Number.isInteger(i)&&sections[i]).map(i=>({...sections[i],sourceIndex:i}));}
 function slides(song){return ordered(song).map(s=>({text:s.text,label:song.title+(s.section?' — '+s.section:'')}));}
 function wrapLine(line,trigger,width){
  if(line.length<=trigger)return [line];
  const parts=[];
  let current='';
  for(const word of line.split(/\s+/)){
   if(current&&current.length+word.length+1>width){parts.push(current);current='';}
   current+=(current?' ':'')+word;
  }
  if(current)parts.push(current);
  return parts;
 }
 function smartBreaks(lines,count){
  const cost=new Array(lines.length+1).fill(Infinity),next=[];
  cost[lines.length]=0;
  for(let start=lines.length-1;start>=0;start--){
   let length=0;
   for(let end=start+1;end<=Math.min(start+count,lines.length);end++){
    const line=lines[end-1],total=end-start;
    length+=line.length;
    const phraseBreak=end===lines.length?0:/[.!?…][”"'’)]*$/.test(line)?-5:/[,;:][”"'’)]*$/.test(line)?-2:0;
    const orphan=total===1&&lines.length>1&&count>1?18:0;
    const score=24+Math.pow(count-total,2)+orphan+phraseBreak+Math.max(0,length-count*50)/10+cost[end];
    if(score<=cost[start]){cost[start]=score;next[start]=end;}
   }
  }
  return next;
 }
 function splitLines(sections,count=4,{smart=false}={}){
  count=Number(count);
  if(!Number.isInteger(count)||count<1||count>12)throw Error('Choose 1–12 lines per slide.');
  return sections.flatMap(section=>{
   const lines=section.text.split('\n').map(line=>line.trim()).filter(Boolean).flatMap(line=>wrapLine(line,smart?72:100,smart?64:70));
   const next=smart?smartBreaks(lines,count):null,result=[];
   for(let start=0;start<lines.length;){
    const end=next?next[start]:start+count;
    result.push({...section,text:lines.slice(start,end).join('\n')});
    start=end;
   }
   return result;
  });
 }
 function prepare(song,count=4,options){const original=parse(song.lyrics),groups=original.map(s=>splitLines([s],count,options)),starts=[];let n=0;for(const g of groups){starts.push(n);n+=g.length;}const order=(song.order?.length?song.order:original.map((_,i)=>i)).filter(i=>Number.isInteger(i)&&groups[i]).flatMap(i=>groups[i].map((_,j)=>starts[i]+j));return {...song,lyrics:serialize(groups.flat()),order,linesPerSlide:count};}

 function key(song){return String(song.title||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')+'|'+String(song.author||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');}
 function duplicate(songs,song){return songs.find(s=>s.id!==song.id && (key(s)===key(song) || String(s.lyrics).trim()===String(song.lyrics).trim()));}
 function operation(sections,index,action){const a=sections.map(s=>({...s}));if(!a[index])return a;
  if(action==='delete')a.splice(index,1);
  if(action==='duplicate')a.splice(index+1,0,{...a[index]});
  if(action==='up'&&index>0)[a[index-1],a[index]]=[a[index],a[index-1]];
  if(action==='down'&&index<a.length-1)[a[index+1],a[index]]=[a[index],a[index+1]];
  if(action==='merge'&&a[index+1]){a[index].text+='\n'+a[index+1].text;a.splice(index+1,1);}
  if(action==='split'){const lines=a[index].text.split('\n'),mid=Math.ceil(lines.length/2);if(lines.length>1)a.splice(index,1,{...a[index],text:lines.slice(0,mid).join('\n')},{...a[index],text:lines.slice(mid).join('\n')});}
  return a;
 }
 function usableWords(input){
  if(typeof input!=='string'||input.length>100000)return '';
  const text=input.replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'').trim();
  if(!/[\p{L}\p{N}]/u.test(text)||/^(?:\[?\s*instrumental\s*\]?|(?:no )?lyrics (?:not found|unavailable|not available)|no lyrics(?: found)?|not found|null|undefined)[.!]?$/i.test(text))return '';
  if(/^(?:<!doctype|<html\b|<script\b)/i.test(text))return '';
  return text;
 }
 function fromRecord(r){
  if(!r||!Number.isSafeInteger(r.id)||typeof r.trackName!=='string'||!r.trackName.trim()||r.instrumental)return null;
  const lines=typeof r.syncedLyrics==='string'?r.syncedLyrics.replace(/^(?:\[\d{1,3}:\d{2}(?:[.:]\d+)?\])+[ \t]*/gm,'').replace(/^\[(?:ar|ti|al|by|offset):.*\]$/gm,''):'';
  const text=usableWords(r.plainLyrics)||usableWords(lines);
  if(!text)return null;
  return {title:r.trackName.trim(),author:typeof r.artistName==='string'?r.artistName.trim():'',lyrics:text,source:{name:'LRCLIB',url:'https://lrclib.net/api/get/'+r.id,id:r.id}};
 }

 function importText(raw){let text=String(raw).replace(/\r\n?/g,'\n').trim();const lines=text.split('\n');let title=lines.shift()?.trim()||'Imported song';
  // SongSelect downloads often use an underline below the title.
  if(/^[-=]{3,}$/.test(lines[0]?.trim()||''))lines.shift();
  const credit=lines.findIndex(l=>/^(?:CCLI (?:Song|License) #|©|Copyright\b|All rights reserved\b)/i.test(l.trim()));
  const credits=credit>=0?lines.splice(credit).join('\n'):'';
  text=lines.join('\n').replace(/^(Verse\s*\d*|Chorus\s*\d*|Bridge\s*\d*|Intro|Outro|Ending|Tag|Pre[- ]Chorus\s*\d*)\s*$/gim,'[$1]').trim();
  return {title,author:'',lyrics:text,source:credits?{name:'Imported text',credits}:null};
 }
 const api={layout,parse,serialize,ordered,slides,splitLines,prepare,key,duplicate,operation,usableWords,fromRecord,importText};
 if(typeof module!=='undefined')module.exports=api;else scope.KOGGLyrics=api;
})(typeof window!=='undefined'?window:globalThis);
