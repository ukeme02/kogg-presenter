/* KOGG Presenter — lightweight offline browser core. */
const CACHE = 'kogg-presenter-v190';
const ASSETS = [
  './wifi-remote/index.html', './wifi-remote/sw.js', './css/remote.css', './css/wifi-remote.css', './js/wifi-transport.js', './js/wifi-pairing.js', './js/wifi-remote.js', './js/remote-tools.js', './js/remote-workspace.js', './js/wifi-remote-operator.js', './js/vendor/qrcode.js', './js/vendor/jsqr.js',
  './js/media-sync.js', './js/service-media.js', './js/media.js', './js/media-deck.js', './js/media-display.js', './js/community.js', './js/community-library.js',
  './', './index.html', './display.html', './landing.html', './setup.html', './css/landing-overview.css', './js/landing-setup.js', './css/landing.css', './css/landing-experience.css', './css/landing-editorial.css', './css/landing-product.css', './js/landing.js', './js/landing-tour.js', './js/landing-experience.js', './images/landing/light-640.webp', './images/landing/light-1280.webp',
  './icons/kogg-wordmark.svg', './icons/kogg-media.webp', './css/app.css', './css/studio.css', './css/display.css', './css/name-tags.css', './js/app.js', './js/theme-studio.js', './js/display.js',
  './try.html', './css/landing-story.css', './js/landing-story.js', './css/website-appearance.css', './js/website-appearance.js',
  './images/landing/sanctuary-evening-768.webp', './images/landing/sanctuary-evening-1536.webp',
  './images/landing/presenter-windows.png', './images/landing/presenter-phone.png',
  './images/landing/rehearsal-680.webp', './images/landing/rehearsal-1360.webp',
  './images/landing/broadcast-720.webp', './images/landing/broadcast-1440.webp',
  './js/sync.js', './js/library.js', './js/relay.js', './js/obs-connect.js', './js/obs-desk.js', './js/obs-receiver.js', './js/offline.js', './js/scripture-tools.js', './js/bible-providers.js', './js/licensed-scripture.js', './js/bible-downloads.js', './js/content.js', './js/notes.js', './js/slides.js', './js/slides-deck.js', './js/stream.js', './js/stream-deck.js', './js/remote-operator.js', './js/cloud-transport.js', './js/cloud-remote-session.js', './js/cloud-remote-operator.js', './js/rehearsal.js', './js/rehearsal-deck.js', './js/lyrics.js', './js/lyrics-sources.js',
  './js/vendor/supabase.min.js', './js/vendor/supabase-LICENSE.txt', './js/supabase-config.js', './js/idb.js', './data/kjv.json', './data/bsb.json', './data/kjvs.json', './data/ibibio.json', './data/strongs.json', './data/hymns.json', './data/content-catalog.json', './data/hymnary-sources.txt', './data/bible-sources.txt',
  './fonts/NunitoSans-Variable.woff2', './manifest.webmanifest',
  './icons/kogg-symbol.svg', './icons/kogg-symbol-light.svg', './icons/kogg-symbol-white.svg', './icons/kogg-symbol-ink.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/icon.svg', './icons/icon-maskable.svg',
];
// Base prepares KJV, BSB, KJV Strong’s and Ibibio plus the lexicon. Extra translations cache only when used.
const OPTIONAL_ASSETS = [
  './tour.html','./community.html','./css/community.css','./js/community-page.js',
  './data/hymns-extra.json','./data/web.json','./data/asv.json','./data/ylt.json','./data/darby.json','./data/akjv.json','./data/webster.json','./data/geneva1599.json','./data/lsv.json','./data/bbe.json','./data/erv.json','./data/yoruba.json','./data/hausa.json','./data/igbo.json','./data/msb.json','./data/efik-nt.json'
];
// BEGIN ASSET HASHES
const ASSET_HASHES = {
  "./wifi-remote/index.html": "f7ce5ea8ad9ad075c1cdf14a1cb6f8a6a53cc961d5a50ace3f4efca2daa47891",
  "./wifi-remote/sw.js": "b9947953cf3b6830964642d2319b399a3fc0f3241c5c91efa1b3b0a9ec03d31c",
  "./css/remote.css": "339e8a4528a78c3752bd755e7fa26bbe831ed42fab12702015cbd9285da9d816",
  "./css/wifi-remote.css": "23cd80b84907376af0f559adb10c97a689eaff5058fb4753dc7729811b4c7480",
  "./js/wifi-transport.js": "50e7b0159df25a15576998eddff4826d8ee74265d299605538a94b692f6f1710",
  "./js/wifi-pairing.js": "e8b0d9a970b2dfe7682285c1954327bebfa0fcec417bb150a84efee0062e8fcb",
  "./js/wifi-remote.js": "85698bbe071d1c010fa7e546b3b63b9712e55e5d8cb386b0bd88c85e3c67bc1c",
  "./js/remote-tools.js": "8cb184469b8f733517f5ed3325cf509c553590326d79bafa51e780795214e4ab",
  "./js/remote-workspace.js": "3fcd85d189b63600cd59e5504b6e1343793e89be14f59d494b192a2508f5b549",
  "./js/wifi-remote-operator.js": "ccc1466ead8a4e6ce0bb5c0557cf3dfc0bc89c5a3c1079a8993fa90e4ebc1330",
  "./js/vendor/qrcode.js": "79ec86f82856005b1c887905cfccfcfbec3821ca61c7fd5a952faa5f778f791c",
  "./js/vendor/jsqr.js": "bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859",
  "./js/media-sync.js": "5bfc8d70552d3c737be02d61ebf32066bfb345c33bcbba3fc2c0d15d109ed1a7",
  "./js/service-media.js": "b2cf32ab25e785efecab7b6185e3fd3a4603ac769078d8d075e9f3291b6abac0",
  "./js/media.js": "e6ee2ab9c19eb553a91bc736c42d095554d67b32550f5638f94b2caae758d0cb",
  "./js/media-deck.js": "d028cf1f24dab260cf2652ff04ee381284cd61c9fc22aae3b5c8ef0078ebfec1",
  "./js/media-display.js": "967ca42aa916c9f03b5672975f2e051377dd2da3b8e2086b5ba4162be93d9ca0",
  "./js/community.js": "d16cb1957758c6f73461c0db4bb4ee99b3091332af07121d3d570a31c67e1159",
  "./js/community-library.js": "cf6e98102ac35b71b5d87c3c4ad51be08fa603d16e5ee1326eee1b8818682abc",
  "./": "27de841bcd4fa67c6225b6c4f803c652ca2b7da0a4d58faa0b555f218500334d",
  "./index.html": "27de841bcd4fa67c6225b6c4f803c652ca2b7da0a4d58faa0b555f218500334d",
  "./display.html": "ed508f7d2cc51a3bc31f2202d5c5fd650662e236c487ef5b5188642940ce65df",
  "./landing.html": "b6d5556a076ad9b2586046a1a555e9906b9b73ef9d68d542b9b630cc253558ec",
  "./setup.html": "694de6879957c170ab981e0bb181611cabd1d8e9e712b13d9708f614360aa429",
  "./css/landing-overview.css": "671c3f5a9ee39a407280b06ac4af958e3d4aa63617b3545a467f5827e5243a9c",
  "./js/landing-setup.js": "8fafb97211c0ce320f3b4a10c34d6a8b819ba840a130e8ebfea5ebf8652c10a2",
  "./css/landing.css": "050661cb16be3fb6671b0b164223999bb2c492ca535a981d630a86c1fdcf819a",
  "./css/landing-experience.css": "bf4f3138a545f6df1f0d29e082a777c51186426dbfb0eccfc529e4b40509bd27",
  "./css/landing-editorial.css": "76e88112c1e384c6fae54923b3763f764e13792095685357c107c8ef5fd727a6",
  "./css/landing-product.css": "bdae485718cf2262501213671e8e2f89b5511fcc3d8ab8506c6d02e64cce350c",
  "./js/landing.js": "6715089df782df6d4b713077349b24f332f577a5e85256ff130e098ec8a95225",
  "./js/landing-tour.js": "9d4a74a9c470a38a31b68d9b10893502d461a5428401d72ccb1a0203a65fec3e",
  "./js/landing-experience.js": "b841f776cef3852e84a877683bcb5ab3cf2ad1f5bb29e50ac1c643466e1956ea",
  "./images/landing/light-640.webp": "aa5a4329623c8a874c4d0ea9a9ffdf74b3a99a181b0a376c8fb9f775eec0cf3b",
  "./images/landing/light-1280.webp": "97bb9d4f6645cab8cbb1f6ef8fe5cd8616965bb3430a9248ed76c7984ef29ab5",
  "./icons/kogg-wordmark.svg": "783e193881395f9c39477d864d60e66870bdab8898cc88c218972af690dde29a",
  "./icons/kogg-media.webp": "d984963b8679d789f8bc0e08be3071f455810c73ad007eba94c1d8ee9a69e3fd",
  "./css/app.css": "110c4b6cdecd12b4e984ee2f12ba59a28fed65a4b04b98e8068174ba92491c97",
  "./css/studio.css": "c16e1955d4235e7ad1dbd288e86ba49552d7c439ebf54647a5f5f6324f7324ca",
  "./css/display.css": "cad125ea69f7bf050bf1046cc3d7b804f8e27ba71056e2783447d14b1d62f4e1",
  "./css/name-tags.css": "8831839fb28246661225ae74bc6e1f8b624c7b483d2cd464814183d837cc0542",
  "./js/app.js": "5bd4602afcaddfdf6acb1cbbbb14d9fdf2c3fd18a8a0ca00ebc553c61aa1b6b5",
  "./js/theme-studio.js": "34a167a219d0e9d7aee62293d5c2ce2deb26a839acf4907499a9e8d19244bde9",
  "./js/display.js": "ee607134bbbcd341809055c53a9fcfd7dc63b0334fe4e2a81bc4f3af14291ea9",
  "./try.html": "a7f17133133bc6824d77af1aec7e2d2eff0a8ca83dcfaeee8139bab4f3e0c23c",
  "./css/landing-story.css": "8badc5f11b3bab0ecaf7cba351611a0c997d094b71d81d79911256c0e37a40ad",
  "./js/landing-story.js": "2c64cd533ad717105817bc84c689a5a0bfa8ebce8560220bdee5b69b6e0a6c31",
  "./css/website-appearance.css": "6c03b376db121f30c64f4be5b8b3552bde4b7f7d3cf414a87c804492dac55783",
  "./js/website-appearance.js": "b5072d7d34bf0839e03154832304f18c6a2e2f4ae7ab6e13fbf57211d2f9ca8d",
  "./images/landing/sanctuary-evening-768.webp": "8de50e458ea5ac0151ea387c8dcbf4b1d478ed7d1a94042ec779232c3d6d91f1",
  "./images/landing/sanctuary-evening-1536.webp": "283f5396aebfadc96fb4721c976e0f989143359c4850278f18d01cc62a817c83",
  "./images/landing/presenter-windows.png": "be2a0ae7f55a4cd21cf0da2e21ac2a8bfa0bc70b5f020c2830347c8903667416",
  "./images/landing/presenter-phone.png": "b482398285b15cab33c18f0f9384854aee8cf4738a4aa184666a36b4653a6a12",
  "./images/landing/rehearsal-680.webp": "014bad3142209986108be4bbe06d18b58afb752268e578cc2bfe9970c9bbd8c2",
  "./images/landing/rehearsal-1360.webp": "fe9b1b79bf0075840353eef6bedbaf8ff4f8e2eb771dcba55a4074281b68079c",
  "./images/landing/broadcast-720.webp": "7d630bd8519f7198ffb076d06957e1ab33c3089efb38040640aac9a97ea90a5b",
  "./images/landing/broadcast-1440.webp": "ed042cffc3fd56a386a70d44c5a3b75fb50899241d60fb3f45b3e72cbfcf669b",
  "./js/sync.js": "7b1f5b7111e1c39622a71c29b46f6d90be1cddc08fa16b1060c38d977a2f96f9",
  "./js/library.js": "ed35efdcb765fe982bf7769b85191cffb73e4bbc16999f21bcdddfb9c6cc9328",
  "./js/relay.js": "43b769e6d2612851b58fa0b448d0d870313c29230b4bca63cc333762578a2777",
  "./js/obs-connect.js": "126b64b1321cd44b0133a75ba4ba1558d3aa5ae89709fe4e7f9c26852ce0ff78",
  "./js/obs-desk.js": "0061b45121280e50dfe4e5bddad14c841c1fa7129cba8cdffd07703e85459a45",
  "./js/obs-receiver.js": "43882327995262c80da42de0dcdfd726531a72ba4df945c70dbf5d135ec63a5e",
  "./js/offline.js": "271c0e758039f24f2b3e578696bfcc8bc8abb39355c6f9ac13254a5fb5b79a02",
  "./js/scripture-tools.js": "fdbb160108a0dd53c2615971e920d925aa119eb6563ad409db420416641722f2",
  "./js/bible-providers.js": "77facfa954d13efa4fa7273a2c69d7885c24918469e17a48bec7238802480643",
  "./js/licensed-scripture.js": "79c0311e9fd8f2a15b84f317a0a69da1ccce6cdcddd94d4835105eaaa668d6e9",
  "./js/bible-downloads.js": "9ddef20f4a3f6c9e0ba1229bad034ef53595db1336663d19ccb5f619d056a27c",
  "./js/content.js": "e46ac71124b0b0b356fa2f6887b744e87a34525e1d4c1fdef32a763666de67ec",
  "./js/notes.js": "19a7c289292a2bf363f5467d03ffb5dbd1df4405e945a73fce9e6a568378b305",
  "./js/slides.js": "ec471d2f3c6ec18d0a89d86c37709ddff6e252301c82698bccb83d57d198c56b",
  "./js/slides-deck.js": "35d582b395255a0edf599de0e2a1eb8dd518002001209be89a169e1bf641f8b8",
  "./js/stream.js": "5724ad878743233e73177201d383393b9d11a0c78d3d6c1c2ad07b37faef0070",
  "./js/stream-deck.js": "83d7df6ce14561b18080f9426405dde709e25eb1c3885c753fc208093fce7c61",
  "./js/remote-operator.js": "62f2ca6ee80e2e8c9e7a16642d19952ca0bfe565302f9ffa05efccd8b98824c8",
  "./js/cloud-transport.js": "a02855ff55cdd241bc11e36db558ad52c3128d59db0018427fa686467dd5b1f1",
  "./js/cloud-remote-session.js": "bd135f318e1af2dcdabae439de73817c326825936b45030d1e08d27baa86401b",
  "./js/cloud-remote-operator.js": "093ae9349bf999ccbbff0d8e99840b9bc8755e25dbcd123589da975effd06bff",
  "./js/rehearsal.js": "3ffad2100c3de696500bdf5213808d2ba18354d1c81c198d7198b2acfe1bc7c1",
  "./js/rehearsal-deck.js": "170383c14ed5e38dc6eb414889e777ae0cedf333f9df4bd643ca354eb3a5ce17",
  "./js/lyrics.js": "1990037a87cdee055601943f18a6b87077d25790eb75e0f5328a4df6739389e7",
  "./js/lyrics-sources.js": "c302a5a932eba78be32b23e5799be39725bb7543968576ed427d3994ed8e4bae",
  "./js/vendor/supabase.min.js": "a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce",
  "./js/vendor/supabase-LICENSE.txt": "334dd6820e2eaeab2064e7c59001b810566728a28a41a7c1dbf69bbee17d0936",
  "./js/supabase-config.js": "5c3ebf851c7a921f6fc47a847ebb46a2abb507d228f8839cc760f1802c80abe5",
  "./js/idb.js": "c29a15d3dee35cf4be5d1aea348340f85ffafab3ccfabcb7eadba75349ad6b02",
  "./data/kjv.json": "ab22e4f47e597771af955496f73a597f912abe31ed470390170e39c9fa9823c0",
  "./data/bsb.json": "b7020de50a79027c7df3b80bef74de882bf613cbc08094f5bfd192b05876d9e8",
  "./data/kjvs.json": "f60939897ef101d0b364093d01ec3a9f0fbcd016beb1c3117bd99cc361b10c2c",
  "./data/ibibio.json": "213b0ff60c771ba2de1871d36c0add24afc532a3a756a69f89eb2d8a31fcf387",
  "./data/strongs.json": "ba4c61ee811ea77baef46ff8005f474c3ca17e82789f35555a7dec526dcae2d3",
  "./data/hymns.json": "72971f0b07610cff43aacdaa7155af61ce61e3e9599d1f4a31d77018e74b3fb6",
  "./data/content-catalog.json": "780cca2e42e61d50025a06ffb6adb8f29d955d4eb0ce51cc5b26e45d952c6e08",
  "./data/hymnary-sources.txt": "9b2bf737a72571c502c81769d25cd5b6888e55e9c546b87c8a07774484429361",
  "./data/bible-sources.txt": "0679761749aabaf2388a0f55760fc6fd6e0c258a6980c06f1c4371a4df7f2292",
  "./fonts/NunitoSans-Variable.woff2": "2aa25c4d77cd59bc487ac0318544c175a33b8fd3cf6df4583854b07dcf9497a5",
  "./manifest.webmanifest": "a641166bcd0ca03155b460d58c6443ac7398eb3aa4c3ff43f69f6368b1b217e2",
  "./icons/kogg-symbol.svg": "182327147c07285aa5d839c0fa4701d1dd3f35a2018d821e0f90c84c19a0a4ca",
  "./icons/kogg-symbol-light.svg": "22f7fe9f168bb86ecb27a83c4749504f0132c73bf502f54901f5c543b0712fd2",
  "./icons/kogg-symbol-white.svg": "0578bc70b82a13978981edd3292e18f3795f008b10647a1140c096a84d39617e",
  "./icons/kogg-symbol-ink.svg": "6c085d79eaefda3acc04404283550aec742fd802f354e284c4eca65a68f10341",
  "./icons/icon-192.png": "cc502ad57df5015fb97855b5f0b7b8c9eaae2932291af006e455564926bd89b1",
  "./icons/icon-512.png": "815bddb79ec14395bca695335e31c6bd7d954eb87abd17917f17fe9962c0f626",
  "./icons/icon-maskable-512.png": "7d23e38042e3a6930ad8b6281ac9c8838d0713293604aa7d8333b189af7828a7",
  "./icons/apple-touch-icon.png": "a5b631a16c43bc5e5eb3afa00983c35e57ba9ea8048feb40c3f991b0ac249294",
  "./icons/icon.svg": "5a0f198d5f641be8ba303ba04515bd2a317c912f50445e1c33b89a2ca995b30a",
  "./icons/icon-maskable.svg": "3bae5f287c463637c98be5d0a4bef622d7d07d5d0eee6a33cc0d7585d946d4fd",
  "./tour.html": "c6a7dba2f0837ff575a47929bd5ea9ccb6ec0a4b3df9f07b2519d9e66383affb",
  "./community.html": "f0f998f3ffd076245a177f24cd2cc50d9fd7e7b3f282d9ac54bea889c72b89d7",
  "./css/community.css": "1b6aa3db865d3f30d81d6b695c953c7f153baa1032ee9759a8b4691c50afeece",
  "./js/community-page.js": "c0719a4c6edcd3c59958d0663a434c1ecb8a9baf40f64d1675b92b876645841a",
  "./data/hymns-extra.json": "9f30b9660889ba3a54068ffa56674df34d9a8698519067ef8e164f4a5de432fb",
  "./data/web.json": "29ef26a1b12dde5612d4cabd2a6b08d6925e1375244bc38aacc8fbf2864566e8",
  "./data/asv.json": "698bd7d0b21ecdf17061c43edf6aee8e13a45a755a6bdc6221300f39693b53e8",
  "./data/ylt.json": "94ded2ddfa69ce361ad257e2a2b5534f5a130dd5b0e213653b0a44b1de4afffc",
  "./data/darby.json": "0ccea1fe1c7257adbe098c8017c16bc7292c18e9e34c5a9ee6fd43fa065bee35",
  "./data/akjv.json": "facc7c20df5925e996bcadf7bbcc8edc935477d4a5e025ef3bc3e9a09ffd82ec",
  "./data/webster.json": "b647825d5f976de341fa9fed94b0afc0ab4e97ca7cd2687174fe0a42333d993d",
  "./data/geneva1599.json": "22ec538e99b823acb4a0783f037d79f23b6f4851cd6b48f98ae92240593c643a",
  "./data/lsv.json": "0645e5b2bacd0ec8ec450ebb3324a2f147e7ec19a63f198ea9e9de6426f1b28b",
  "./data/bbe.json": "4ab11d2c8143c2f2610dac80d832128f6a1db9d943581a4e7941986166e2a512",
  "./data/erv.json": "b8a3a9f70ef06dfc2c3e5b6c1669f3b3225760a103415f74c6fb30741613ca2b",
  "./data/yoruba.json": "34eea9f1af0542e27b69b61f3ec760393729d203d24f730180ac4b2516f1702a",
  "./data/hausa.json": "d308aa99151cf9f06b294143ba4fda7438a7cbcfb54fa27282c3e756a18cdd9b",
  "./data/igbo.json": "a6fb9efa1d89b9dd71118bca78c4eb7b34bdce06e419c667b322ec6d5718110d",
  "./data/msb.json": "a018c8f5df245d77193c2a78e043d730cea12e4336d0f544ba562a0e7cd47c87",
  "./data/efik-nt.json": "f951955a668469704910bebb9ee568ff196df6c6ae70fc978a6c8f51249a016b"
};
// END ASSET HASHES
const HASH_KEY = './__asset_hashes__';
const packedAssets = new Set(['kjv','bsb','kjvs','ibibio','strongs','hymns'].map(file=>'./data/'+file+'.json'));
const packedHeader = 'X-Kogg-Offline-Encoding';
const canPack = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
const managedAssets = new Map([...ASSETS, ...OPTIONAL_ASSETS].map(asset => [cacheKey(asset), asset]));
let preparing = null;
function cacheKey(input) {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (/\/(display|landing|try|setup|tour|index)$/.test(url.pathname)) url.pathname += '.html';
  if (/\/wifi-remote\/?$/.test(url.pathname)) url.pathname = url.pathname.replace(/\/?$/, '/index.html');
  url.search = '';
  return url.href;
}
function usableResponse(response) {
  // A cached redirected response can fail navigation requests with ERR_FAILED.
  return response.redirected ? new Response(response.body, {status:response.status,statusText:response.statusText,headers:response.headers}) : response;
}
function unpackAsset(response, asset) {
  if (!packedAssets.has(asset) || response.headers.get(packedHeader) !== 'gzip') return usableResponse(response);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip')), {
    headers:{'Content-Type':'application/json; charset=utf-8'},
  });
}
function packAsset(response, asset) {
  if (!canPack || !packedAssets.has(asset) || response.headers.get(packedHeader) === 'gzip') return usableResponse(response);
  // The fetch body is already decoded by the browser. Store a smaller copy without the server's transport headers.
  return new Response(response.body.pipeThrough(new CompressionStream('gzip')), {
    headers:{[packedHeader]:'gzip','Content-Type':'application/gzip'},
  });
}
async function matchesRelease(response, asset) {
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return hash === ASSET_HASHES[asset];
}
async function offlineStatus(error) {
  const cache = await caches.open(CACHE);
  const present = await Promise.all(ASSETS.map(asset => cache.match(cacheKey(asset))));
  const done = present.filter(Boolean).length;
  const ready = done === ASSETS.length && !!await cache.match(cacheKey(HASH_KEY));
  return {type:'offline-status',ready,done,total:ASSETS.length,error:error || ''};
}
async function broadcastStatus(message) {
  const clients = await self.clients.matchAll({includeUncontrolled:true});
  clients.forEach(client => client.postMessage(message));
}
async function notify(error) { await broadcastStatus(await offlineStatus(error)); }
async function prepareOffline() {
  if (preparing) return preparing;
  preparing = (async () => {
    const cache = await caches.open(CACHE);
    const refreshOptional=new Set();
    // Carry only verified unchanged content; legacy caches are hashed once.
    for(const prior of (await caches.keys()).filter(key=>key.startsWith('kogg-presenter-')&&key!==CACHE).reverse()){
      const old=await caches.open(prior);let priorHashes={};
      try{
        const metadata=await old.match(cacheKey(HASH_KEY));
        const record=metadata&&await metadata.json();
        if(record?.verified===true)priorHashes=record.hashes||{};
      }catch{}
      for(const asset of new Set([...ASSETS,...OPTIONAL_ASSETS])){
        if(await cache.match(cacheKey(asset)))continue;
        const response=await old.match(cacheKey(asset));if(!response)continue;
        const wasPacked = packedAssets.has(asset) && response.headers.get(packedHeader) === 'gzip';
        const unchanged = (!wasPacked || canPack) && (priorHashes[asset]
          ? priorHashes[asset] === ASSET_HASHES[asset]
          : await matchesRelease(unpackAsset(response.clone(),asset),asset).catch(()=>false));
        if(unchanged)await cache.put(cacheKey(asset),packAsset(response,asset));
        else if(OPTIONAL_ASSETS.includes(asset))refreshOptional.add(asset);
      }
    }
    // Inspect once and count completed core files instead of rescanning every file per download.
    const core=new Set(ASSETS),assets=[...new Set([...ASSETS,...refreshOptional])];
    const present=await Promise.all(assets.map(asset=>cache.match(cacheKey(asset))));
    let done=assets.filter((asset,i)=>core.has(asset)&&present[i]).length;
    const report=(ready=false)=>broadcastStatus({type:'offline-status',ready,done,total:ASSETS.length,error:''});
    await report();
    const pending=assets.filter((asset,i)=>!present[i]);let next=0,failure=null;
    // Bound setup downloads so low-memory devices do not open the whole library at once.
    await Promise.all(Array.from({length:Math.min(6,pending.length)},async()=>{
      while(!failure&&next<pending.length){
       try{
        const asset=pending[next++],key=cacheKey(asset);
        const response=await fetch(key,{cache:'reload',redirect:'follow'});
        if(!response.ok)throw new Error('Could not prepare '+asset);
        if(!await matchesRelease(response,asset))throw new Error('Could not verify '+asset+'. Retry after the update finishes publishing.');
        await cache.put(key,packAsset(response,asset));
        if(core.has(asset))done++;
        await report();
       }catch(error){failure=error;}
      }
    }));
    if(failure)throw failure;
    await cache.put(cacheKey(HASH_KEY),new Response(JSON.stringify({verified:true,hashes:ASSET_HASHES}),{headers:{'Content-Type':'application/json'}}));
    await report(true);
  })().catch(async error => { await notify(error.message); throw error; }).finally(() => { preparing = null; });
  return preparing;
}
self.addEventListener('install', event => { event.waitUntil(prepareOffline()); });
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('kogg-presenter-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()).then(() => notify()));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'offline-status-request') event.waitUntil(offlineStatus().then(status => event.source?.postMessage(status)));
  if (event.data?.type === 'prepare-offline') event.waitUntil(prepareOffline());
  if (event.data?.type === 'activate-update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || (url.pathname.startsWith('/__kogg/') || /\/api\//.test(url.pathname))) return;
  const key = cacheKey(event.request);
  const asset = managedAssets.get(key);
  const cached = () => caches.open(CACHE).then(cache => cache.match(key));
  const network = async () => {
    const response = usableResponse(await fetch(event.request,{redirect:'follow'}));
    if (response.ok) {
      if(asset&&!await matchesRelease(response,asset))throw new Error('File does not match this release.');
      const cache = await caches.open(CACHE);
      await cache.put(key,packAsset(response.clone(),asset)).catch(() => {});
    }
    return response;
  };
  const offline = () => new Response('Not available offline yet. Reconnect in the operator and retry preparing offline.',{status:503});
  // A release stays immutable. Update installation prepares the next complete
  // release separately; it activates after old operator/output tabs are closed.
  event.respondWith(cached().then(response=>response?unpackAsset(response,asset):network()).catch(offline));
});
