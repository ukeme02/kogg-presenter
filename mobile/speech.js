// Generated from js/app.js by update-asset-manifest.cjs
const NUMWORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, first: 1, second: 2, third: 3,
};
const NAV_WORDS = ['next', 'forward', 'advance', 'back', 'previous', 'blank', 'black',
  'logo', 'stop', 'listening', 'amen', 'go', 'live', 'clear'];

function numberize(words) {
  // turn spoken number words into digits: "twenty three" -> "23"
  const out = [];
  let acc = 0;
  const flush = () => { if (acc) { out.push(String(acc)); acc = 0; } };
  for (const w of words) {
    let n = null;
    if (NUMWORDS[w] != null && !NAV_WORDS.includes(w)) n = NUMWORDS[w];
    else if (/^\d+$/.test(w)) { flush(); out.push(w); continue; }
    if (n == null) { flush(); out.push(w); continue; }
    if (n === 100) { acc = (acc || 1) * 100; continue; }
    if (n >= 10 && n % 10 === 0) {
      if(acc>=100 && acc%100===0)acc+=n;else {flush();acc=n;}
      continue;
    }
    const joinsTens=acc>=20 && acc%10===0 && n<10;
    const joinsHundreds=acc>=100 && acc%100===0 && n<100;
    if(acc && !joinsTens && !joinsHundreds)flush();
    acc += n;
  }
  flush();
  return out;
}

function spokenInput(query){
  const clean=query.trim().toLowerCase().replace(/[,.!?]+$/,'')
    .replace(/^please\s+|\s+please$/g,'')
    .replace(/^(?:go live|go(?:\s+to)?|show(?: me)?|open|find|present|turn to|read|scripture)\s+/,'')
    .replace(/^(?:the )?book of\s+/,'')
    .replace(/^([1-3])(?:st|nd|rd)\s+/,'$1 ')
    .replace(/\bhundred and\b/g,'hundred')
    .replace(/(?<=[a-z])[-–—](?=[a-z])/g,' ').replace(/[-–—]|\b(?:through|thru|to)\b/g,' - ')
    .replace(/\bchapters?\b/g,' ').replace(/\b(?:and\s+)?verses?\b/g,' : ')
    .replace(/:/g,' : ').replace(/[,!?]+/g,' ').replace(/\s+/g,' ').trim();
  return numberize(clean.split(' ')).join(' ').replace(/\s*:\s*/g,':').replace(/\s*-\s*/g,'-');
}
// These substitutions are suggestions only. Never use a near match to
// trigger a command, start a song, or put an unconfirmed verse on air.
function voiceSuggestion(raw){
  // Normalise only reference-shaped phrases. The original transcript stays
  // available for review and commands never run on the corrected words.
  const words=String(raw).normalize('NFKC').toLowerCase().replace(/[’]/g,"'").replace(/[,!?;]+/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(?:please |now )?(?:let(?:'s| us) |can (?:we|you) |could you )?(?:open|turn|go|take us|read|look|show)(?: (?:our|your|the) bibles?)?(?: to| at| from| up)?\s+/,'')
    .replace(/^(?:the )?(?:book|gospel|epistle) (?:of|according to)\s+/,'')
    .replace(/\b(?:versus|verses|verse is|vase|ver is|verse)\b/g,'verse')
    .replace(/\b(?:chapter|verse)\s+(?:number|no\.)\s+/g,m=>m.split(' ')[0]+' ')
    .replace(/\b(?:beginning (?:at|from)|starting (?:at|from)|from|and)\s+(?=verse\b)/g,'')
    .replace(/\b(?:through|to|thru|up to)\s+verse\b/g,'through')
    .replace(/\b(?:chapter chapter|verse verse)\b/g,m=>m.split(' ')[0])
    .replace(/\b(?:chapta|chaptah|charter)\b/g,'chapter')
    .replace(/^(fast|fest|fist|first|second|third)\s+(?=(?:john|peter|timothy|samuel|kings|chronicles|corinthians|thessalonians)\b)/,(_,n)=>({fast:1,fest:1,fist:1,first:1,second:2,third:3})[n]+' ')
    .replace(/^(?:some|sum|sarm|salm|psams)\s+(?=chapter\b|\d)/,'psalms ')
    .replace(/^(?:johns|jon|joan|jawn)\s+(?=chapter\b|\d)/,'john ')
    .replace(/^(?:roman|romance|romans')\s+(?=chapter\b|\d)/,'romans ')
    .replace(/^(?:matthews|mathew|matthew's)\s+(?=chapter\b|\d)/,'matthew ')
    .replace(/\b(?:sam|sams|salms|psalm's)\b(?=\s+(?:chapter|\d|[a-z]+))/,'psalms')
    .replace(/\b(?:axe|ax|acts of the apostles)\b/,'acts')
    .replace(/\b(?:revelations)\b/,'revelation')
    .replace(/\b(chapter|verse|through)\s+(tree|free|won|for|fore|too|to|ate|sex|sicks|tin|fife|six teen|four teen)\b/g,
      (_,part,n)=>part+' '+({tree:3,free:3,won:1,for:4,fore:4,too:2,to:2,ate:8,sex:6,sicks:6,tin:10,fife:5,'six teen':16,'four teen':14})[n]);
  return spokenInput(words);
}
function exactSpokenBook(name,book){
  const key=normKey(name);
  return !!key&&[book.name,book.localName,book.standard].some(n=>n&&(normKey(n)===key||key==='psalm'&&normKey(n)==='psalms'));
}
