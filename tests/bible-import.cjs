'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../js/bible-providers.js');require('../js/bible-import.js');
const C=globalThis.KOGGBibles,I=globalThis.KOGGBibleImport;
const file=(name,s)=>({name,size:s.length,text:async()=>s});
const fixture=()=>C.USFM.map((code,i)=>file(code+'.usfm','\\id '+code+'\n'+Array.from({length:C.CHAPTERS[i]},(_,j)=>'\\c '+(j+1)+'\n\\p\n\\v 1 Fixture '+code+' '+(j+1)+'\n').join('')));
test('USFM reorders canonical books and drops editorial headings, notes and cross references',async()=>{
 const files=fixture();
 files[64]=file('jude.sfm',String.raw`\id JUD
\c 1
\s1 Omit heading
\p
\v 1 Ñwed \it Abasi\it* \f + \ft footnote\f* emi \x + \xt elsewhere\x*.
\q1 next line
\v 2-3 \w ikọ|lemma="info"\w* ama
\v 5 kept.`);
 const out=await I.read(files.reverse(),'Fixture',C);
 assert.equal(out.books.length,66);assert.equal(out.books[0].chapters[0][0],'Fixture GEN 1');
 assert.deepEqual(out.books[64].chapters[0],['Ñwed Abasi emi . next line','ikọ ama','','','kept.']);
 assert.equal(out.books[65].chapters[21][0],'Fixture REV 22');
 assert.equal(out.books.reduce((n,b)=>n+b.chapters.length,0),1189);
});
test('rejects missing or duplicate books and never turns a partial NT into ENA',async()=>{
 const files=fixture();
 await assert.rejects(I.read(files.slice(1),'ENA',C),/65 books/);
 await assert.rejects(I.read([files[0],files[0]],'Other',C),/Duplicate/);
 await assert.rejects(I.read(files.slice(39),'ENA',C),/both Testaments/);
 const nt=await I.read(files.slice(39),'New Testament',C);
 assert.equal(nt.metadata.scope,'NT');assert.equal(nt.books[0].chapters.length,0);
 files[0]=file('GEN.usfm','\\id GEN\n\\c 1\n\\v 1 One verse');
 await assert.rejects(I.read(files,'Test',C),/50 chapters/);
 assert.throws(()=>I.usfm('\\id GEN\n\\c 1\n\\v 1 First\n\\v 1 repeated',C),/numbering/);
 assert.throws(()=>I.usfm('\\id GEN\n\\c 1\n\\v 1 First \\f + \\ft note',C),/Unclosed/);
});
test('local JSON accepts an existing edition, preserves its code and rejects missing chapters',async()=>{
 const nt=require('../data/efik-nt.json');
 const data=await I.read([file('Efik.json',JSON.stringify(nt))],'ENA',C);
 assert.equal(data.translation,nt.translation);assert.equal(data.metadata.scope,'NT');
 assert.deepEqual(data.books[42].chapters[2],nt.books[42].chapters[2]);
 assert.equal(data.metadata.copyright,nt.metadata.copyright);
 assert.throws(()=>I.validate({...data,translation:'ENA'},C),/both Testaments/);
 data.books[42].chapters[2]=[' '];assert.throws(()=>I.validate(data,C),/John 3/);
});
