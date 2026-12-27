/* Parse publisher-supplied Scripture files on this device. Never combine partial
   editions, move a verse into a gap, or use a filename as evidence of a licence. */
(function(global){
  'use strict';
  const fail=message=>{throw Error(message);};
  const clean=s=>s.replace(/\s+/g,' ').trim();
  function parseBook(code,canon) {
    const index=canon.USFM.indexOf(code==='NAM'?'NAH':code);
    if(index<0)fail('Unknown book code '+code+'. Select canonical book files only.');
    const chapters=[];
    let verses,from,to,text='';
    function finish(){
      if(!from)return;
      const line=clean(text);
      if(!line)fail('Empty verse in '+code+' '+chapters.length+':'+from+'. Check the source.');
      verses[from-1]=line;
      // Keep bridged text once, with empty positions for the covered numbers.
      while(verses.length<to)verses.push('');
      from=to=0;text='';
    }
    return {
      index,chapters,finish,
      chapter(number){
        finish();
        if(Number(number)!==chapters.length+1||Number(number)>canon.CHAPTERS[index])
          fail('Check chapter numbering in '+code+' at '+number+'.');
        verses=[];chapters.push(verses);
      },
      verse(number){
        finish();
        const m=/^([1-9]\d{0,2})(?:-([1-9]\d{0,2}))?$/.exec(number);
        if(!verses||!m||+m[1]<=verses.length||+(m[2]||m[1])<+m[1]||+(m[2]||m[1])>200)
          fail('Check verse numbering in '+code+' '+chapters.length+' at '+number+'.');
        from=+m[1];to=+(m[2]||from);
        while(verses.length<from-1)verses.push('');
      },
      add(s){if(from)text+=s;}
    };
  }
  function usx(source,canon){
    if(/<!DOCTYPE|<!ENTITY/i.test(source))fail('Select plain USX without external definitions.');
    const root=new DOMParser().parseFromString(source,'application/xml').documentElement;
    if(root.localName!=='usx'||root.querySelector('parsererror')||root.querySelectorAll('book').length!==1)
      fail('Choose valid USX with one book in each file.');
    const book=parseBook(root.querySelector('book').getAttribute('code'),canon);
    function visit(node){
      if(node.nodeType===3||node.nodeType===4){book.add(node.nodeValue);return;}
      if(node.nodeType!==1)return;
      const tag=node.localName,style=node.getAttribute('style')||'';
      if(tag==='chapter'||tag==='verse'){
        if(node.hasAttribute('eid'))book.finish();
        else book[tag](node.getAttribute('number'));
        return;
      }
      if(['book','note','sidebar','figure','periph'].includes(tag))return;
      if(tag==='char'&&/^(?:va|vp|ca|fm|cat|ref)$/.test(style))return;
      if(tag==='para'){
        if(/^(?:h|toc|mt|imt|s|ms|mr|r|sr|cl|cp|rem|qa|sd|is|ip|iot|io)\d*$/.test(style)||
            (style==='d'&&!node.hasAttribute('vid')&&!node.querySelector('verse'))){
          if(node.querySelector('verse'))fail('Check numbered text in a heading.');
          return;
        }
        book.add(' ');
      }
      for(const child of node.childNodes)visit(child);
    }
    visit(root);book.finish();return book;
  }
  function usfm(source,canon){
    const ids=[...source.matchAll(/^\\id\s+(\w+)/gm)];
    if(ids.length!==1)fail('Choose USFM with one book per file and a book code.');
    const book=parseBook(ids[0][1],canon);
    const body=source.replace(/\\(f|fe|ef|x|ex|fig|va|vp|ca|cat)\s[\s\S]*?\\\1\*/g,'')
      .replace(/\\\+?w\s+([^|\\]*)(?:\|[^\\]*)?\\\+?w\*/g,'$1')
      .replace(/\\(qt|zaln|k)-(?:s|e)\b[^\\]*\\\*/g,'');
    if(/\\(?:f|fe|ef|x|ex|fig|va|vp|ca|cat)\s/.test(body))fail('Unclosed note in '+ids[0][1]+'.');
    let heading=false;
    for(const line of body.split(/\r?\n/)){
      if(/^\\(?:id|ide|h|toc|mt|imt|s|ms|mr|r|sr|cl|cp|rem|qa|sd|is|ip|iot|io|d)\d*(?:\s|$)/.test(line)&&!line.includes('\\v ')){heading=true;continue;}
      if(/^\\/.test(line))heading=false;
      if(heading)continue;
      for(const part of line.split(/(?=\\[cv]\s)/)){
        const marker=/^\\([cv])\s+(\S+)\s*/.exec(part);
        if(marker)book[marker[1]==='c'?'chapter':'verse'](marker[2]);
        const words=part.slice(marker?.[0].length||0).replace(/\\\+?[a-z]+\d*\* ?/gi,m=>m.endsWith(' ')?' ':'').replace(/\\\+?[a-z]+\d*(?:\s+|$)/gi,'');
        if(/[\\|]/.test(words))fail('Unsupported markup in '+ids[0][1]+'. Check the source file.');
        book.add(words+' ');
      }
    }
    book.finish();return book;
  }
  function validate(data,canon){
    if(!data||!Array.isArray(data.books)||data.books.length!==66)fail('Select a complete set of 66 books or all 27 New Testament books.');
    const start=data.metadata?.scope==='NT'?39:0;
    const name=String(data.translation||'').trim();
    if(!name||name.length>40)fail('Enter an edition name of up to 40 characters.');
    if(start&&/^ENA\b/i.test(name))fail('ENA requires both Testaments. Keep an NT edition under its own name.');
    const books=data.books.map((b,i)=>{
      const chapters=b?.chapters;
      const expected=i<start?0:canon.CHAPTERS[i];
      if(!Array.isArray(chapters)||chapters.length!==expected)fail(canon.NAMES[i]+' requires '+expected+' chapters. Check your files.');
      const known=canon.NAMES.indexOf(b.name);
      if(known!==-1&&known!==i)fail('Book order mismatch at '+canon.NAMES[i]+'.');
      chapters.forEach((v,j)=>{
        if(!Array.isArray(v)||!v.length||v.length>200||v.some(s=>typeof s!=='string')||!v.some(s=>s.trim()))
          fail('Check the verses in '+canon.NAMES[i]+' '+(j+1)+'.');
      });
      return {name:canon.NAMES[i],chapters};
    });
    const metadata={scope:start?'NT':'Bible'};
    for(const key of ['copyright','license','language','source'])if(typeof data.metadata?.[key]==='string')metadata[key]=data.metadata[key];
    return {translation:name,metadata,books};
  }
  async function read(files,label,canon){
    if(!files.length)fail('Select the Bible files first.');
    if(files.length>66||files.reduce((sum,f)=>sum+f.size,0)>64*1024*1024)fail('Select up to 66 books with a total size under 64 MB.');
    const text=async file=>(await file.text()).replace(/^\uFEFF/,'').trim();
    if(files.length===1&&/\.json$/i.test(files[0].name)){
      const data=JSON.parse(await text(files[0]));
      if(!data||typeof data!=='object')fail('Choose a KOGG Bible JSON file.');
      data.translation=data.translation||label.trim()||files[0].name.replace(/\.json$/i,'');
      return validate(data,canon);
    }
    if(!label.trim())fail('Enter the edition name printed on the Bible.');
    const books=canon.NAMES.map(name=>({name,chapters:[]}));
    const seen=new Set();
    for(const file of files){
      const parse=/\.usx$/i.test(file.name)?usx:/\.(usfm|sfm)$/i.test(file.name)?usfm:null;
      if(!parse)fail('Select one KOGG JSON file or a set of USX or USFM books.');
      const book=parse(await text(file),canon);
      if(seen.has(book.index))fail('Duplicate book: '+canon.NAMES[book.index]+'. Choose just one edition.');
      seen.add(book.index);books[book.index].chapters=book.chapters;
    }
    const nt=seen.size===27&&[...seen].every(i=>i>=39);
    if(!nt&&seen.size!==66)fail('Found '+seen.size+' books. Select all 66 books or the 27 New Testament books together.');
    return validate({books,translation:label,metadata:{scope:nt?'NT':'Bible'}},canon);
  }
  global.KOGGBibleImport={read,usfm,usx,validate};
})(typeof window!=='undefined'?window:globalThis);
