/* KOGG Presenter — lightweight offline browser core. */
const CACHE = 'kogg-presenter-v206';
const ASSETS = [
  './js/release-check.js', './js/offline-editions.js', './js/offline-bibles.js', './css/offline-bibles.css',
  './wifi-remote/index.html', './wifi-remote/sw.js', './css/remote.css', './css/wifi-remote.css', './js/wifi-transport.js', './js/wifi-pairing.js', './js/wifi-remote.js', './js/remote-tools.js', './js/remote-workspace.js', './js/wifi-remote-operator.js', './js/vendor/qrcode.js', './js/vendor/jsqr.js',
  './js/vmix.js', './js/media-sync.js', './js/service-media.js', './js/media.js', './js/media-deck.js', './js/media-display.js', './js/community.js', './js/community-library.js',
  './', './index.html', './display.html', './landing.html', './setup.html', './css/landing-overview.css', './js/landing-setup.js', './css/landing.css', './css/landing-experience.css', './css/landing-editorial.css', './css/landing-product.css', './js/landing.js', './js/landing-tour.js', './js/landing-experience.js', './images/landing/light-640.webp', './images/landing/light-1280.webp',
  './icons/kogg-wordmark.svg', './icons/kogg-media.webp', './css/app.css', './css/studio.css', './css/display.css', './css/name-tags.css', './js/app.js', './js/theme-studio.js', './js/display.js',
  './try.html', './css/landing-story.css', './js/landing-story.js', './css/website-appearance.css', './js/website-appearance.js',
  './images/landing/sanctuary-evening-768.webp', './images/landing/sanctuary-evening-1536.webp',
  './images/landing/android-verse.webp', './images/landing/android-edit.webp', './images/landing/android-studio.webp',
  './images/landing/presenter-windows.png', './images/landing/presenter-phone.png',
  './images/landing/rehearsal-680.webp', './images/landing/rehearsal-1360.webp',
  './images/landing/broadcast-720.webp', './images/landing/broadcast-1440.webp',
  './js/sync.js', './js/library.js', './js/relay.js', './js/obs-connect.js', './js/obs-desk.js', './js/obs-receiver.js', './js/offline.js', './js/scripture-tools.js', './js/bible-providers.js', './js/bible-import.js', './js/licensed-scripture.js', './js/bible-downloads.js', './js/content.js', './js/notes.js', './js/slides.js', './js/slides-deck.js', './js/stream.js', './js/stream-deck.js', './js/remote-operator.js', './js/cloud-transport.js', './js/cloud-remote-session.js', './js/cloud-remote-operator.js', './js/rehearsal.js', './js/rehearsal-deck.js', './js/lyrics.js', './js/lyrics-sources.js',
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
  "./js/release-check.js": "3b7f5d000196046553c1e611c0cdd428ef4f9cb1406a1e1a68a173d39102ebd1",
  "./js/offline-editions.js": "82dee199672aa106b6752a07a3a464b823820b40ddc5a06f5204ec826fe2d22c",
  "./js/offline-bibles.js": "2ea4a7964f4a05246b2797cfccba6d3749d487975e9275d10fa3403b00e830e8",
  "./css/offline-bibles.css": "de4d68cbc9d2aa8d9abf32c0d79442266352db06642e0774ebc04905ebbaaa3e",
  "./wifi-remote/index.html": "250f8ed90cd826dd3a4aacbde85d7988d5f7f3118f973572a877874380931e99",
  "./wifi-remote/sw.js": "7f493c12aff1dfa3e734325ff3c4e9922194149e28ccc6a4cc95b2a3845e4210",
  "./css/remote.css": "b0673a60846a4788a0fee6998e30a90624d50a1cb84687fafb399529561a01fb",
  "./css/wifi-remote.css": "0e76f7c54047ee4c5f2d5a44d2126b02bf4375dfe5b2734e845bc09976b5aa9b",
  "./js/wifi-transport.js": "ec50ad70ec8e6ec7674a4f19fb47c20440315f08eb19fa4a2a4acb209bb06742",
  "./js/wifi-pairing.js": "36441274a7d22a14f1feb8f56cafd723d9e067e9ee547f77f492c9e61ed74a94",
  "./js/wifi-remote.js": "06ffbffae4c060933232ce902cd54851cd4d189a9ddf625e6bdfc6dfea31a623",
  "./js/remote-tools.js": "9800605b6b85a2f73dfb8590cac09fa68599cdd0d7804bbc32687c3376c47d7b",
  "./js/remote-workspace.js": "3fcd85d189b63600cd59e5504b6e1343793e89be14f59d494b192a2508f5b549",
  "./js/wifi-remote-operator.js": "6274d7b819ac7bf2278bcb9323e8e7c9a0c602a118b467148b50b921cf786620",
  "./js/vendor/qrcode.js": "79ec86f82856005b1c887905cfccfcfbec3821ca61c7fd5a952faa5f778f791c",
  "./js/vendor/jsqr.js": "bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859",
  "./js/vmix.js": "7ab313961461b75d5ec6e315a3832b82a081eab150ddf624d1571e439c628819",
  "./js/media-sync.js": "5bfc8d70552d3c737be02d61ebf32066bfb345c33bcbba3fc2c0d15d109ed1a7",
  "./js/service-media.js": "b2cf32ab25e785efecab7b6185e3fd3a4603ac769078d8d075e9f3291b6abac0",
  "./js/media.js": "e6ee2ab9c19eb553a91bc736c42d095554d67b32550f5638f94b2caae758d0cb",
  "./js/media-deck.js": "d028cf1f24dab260cf2652ff04ee381284cd61c9fc22aae3b5c8ef0078ebfec1",
  "./js/media-display.js": "967ca42aa916c9f03b5672975f2e051377dd2da3b8e2086b5ba4162be93d9ca0",
  "./js/community.js": "d16cb1957758c6f73461c0db4bb4ee99b3091332af07121d3d570a31c67e1159",
  "./js/community-library.js": "cf6e98102ac35b71b5d87c3c4ad51be08fa603d16e5ee1326eee1b8818682abc",
  "./": "d51d71d0078a7cbf410c9c68cdd753e37ea3bd5c4acf4ef60c6eb02f7f6ca80a",
  "./index.html": "d51d71d0078a7cbf410c9c68cdd753e37ea3bd5c4acf4ef60c6eb02f7f6ca80a",
  "./display.html": "ed508f7d2cc51a3bc31f2202d5c5fd650662e236c487ef5b5188642940ce65df",
  "./landing.html": "370be80921100c05b973a8a385cc03b7163281d19d2d71fc234eec16c18aacbd",
  "./setup.html": "74ae25f659abbf1b4f0b716c5330d6891031948822b7ed353c362ca7c36be3c6",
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
  "./css/app.css": "8a4d866acedef434b9301f064d6a7700d1594917ccb26f6a26f47bef8c169f74",
  "./css/studio.css": "68e22a5cd15b058562022c9301015a3175c49eff72e0a716ab84d7dd20ceacee",
  "./css/display.css": "5284df4a1eb8f222ced3fe226b3a3dfb533f16fc25a6ad701cc6d8422f7b38c5",
  "./css/name-tags.css": "8831839fb28246661225ae74bc6e1f8b624c7b483d2cd464814183d837cc0542",
  "./js/app.js": "9e0b5fc686294f6b28be2d4abd022955f0746843d24ebcf00233f657ffae50c6",
  "./js/theme-studio.js": "e556168c0c7f4052aa298cbb32126ef243fb229bbaa6a616ad2ef186a1a8471c",
  "./js/display.js": "70fd8e71d4a9bafa7313a2a09afca13e70ce1808482ead3fb979ddf64b3ec4d1",
  "./try.html": "ca0f44c3c7aa70a7afd5f5bcf3ec060a79ec81af09464552e2d341e9c7e14668",
  "./css/landing-story.css": "c5dcb60e68fedb782946b27aeb7232bdd9dcf8f284812dfc3576cc8873abb05e",
  "./js/landing-story.js": "1178b744e06c2b1aa8b8aa9e2ed418861f3301cdb5f9c27d311854e51f506d51",
  "./css/website-appearance.css": "6c03b376db121f30c64f4be5b8b3552bde4b7f7d3cf414a87c804492dac55783",
  "./js/website-appearance.js": "b5072d7d34bf0839e03154832304f18c6a2e2f4ae7ab6e13fbf57211d2f9ca8d",
  "./images/landing/sanctuary-evening-768.webp": "8de50e458ea5ac0151ea387c8dcbf4b1d478ed7d1a94042ec779232c3d6d91f1",
  "./images/landing/sanctuary-evening-1536.webp": "283f5396aebfadc96fb4721c976e0f989143359c4850278f18d01cc62a817c83",
  "./images/landing/android-verse.webp": "6c8668c18a8ff269940837dcb4dbd51c0966b4e3d22fd1ef77d73906e1ec3b0f",
  "./images/landing/android-edit.webp": "70efdb22b96f18e9d7d59f40088a4c2ffd19fdb8dd3d78bdbdddaac89cdf1295",
  "./images/landing/android-studio.webp": "be24dc33e90a8e946630f092c7c08b9d24cba33bcbd720b8389b3b1803b72d54",
  "./images/landing/presenter-windows.png": "be2a0ae7f55a4cd21cf0da2e21ac2a8bfa0bc70b5f020c2830347c8903667416",
  "./images/landing/presenter-phone.png": "b482398285b15cab33c18f0f9384854aee8cf4738a4aa184666a36b4653a6a12",
  "./images/landing/rehearsal-680.webp": "014bad3142209986108be4bbe06d18b58afb752268e578cc2bfe9970c9bbd8c2",
  "./images/landing/rehearsal-1360.webp": "fe9b1b79bf0075840353eef6bedbaf8ff4f8e2eb771dcba55a4074281b68079c",
  "./images/landing/broadcast-720.webp": "7d630bd8519f7198ffb076d06957e1ab33c3089efb38040640aac9a97ea90a5b",
  "./images/landing/broadcast-1440.webp": "ed042cffc3fd56a386a70d44c5a3b75fb50899241d60fb3f45b3e72cbfcf669b",
  "./js/sync.js": "7b1f5b7111e1c39622a71c29b46f6d90be1cddc08fa16b1060c38d977a2f96f9",
  "./js/library.js": "d4ce4645128a95cabee783b6675f29d7181d3ff67f15aa2e93e5a750ba0372fb",
  "./js/relay.js": "763910ad37365f2db24a0fb11765db5bf218cbf7dedde39d5b27cc87a41c2cfb",
  "./js/obs-connect.js": "cb747e5c4504f2fb47ff42d7081ffc6a22119c89eb66a2793ba2d71c84135663",
  "./js/obs-desk.js": "5803d5d9e81df5bbb973bdcde58863688b523cde26720adba54fb966b6af849b",
  "./js/obs-receiver.js": "6c4d576e428887498b74e1d18e8b212e9233cfa2388f826823e5d4c0a327422b",
  "./js/offline.js": "ed9a8da0e307a417e04e5e5892f47f058f90349e8f047e6241bca73a798fa390",
  "./js/scripture-tools.js": "fdbb160108a0dd53c2615971e920d925aa119eb6563ad409db420416641722f2",
  "./js/bible-providers.js": "f0188984fe8148454c321d9c68e0802cfc2e52c438234a51fcf3ebfdd55f7803",
  "./js/bible-import.js": "5edbafaaff1749fa9eef78081124fd64a86e3694eb3b238c879135a3ba13cb1d",
  "./js/licensed-scripture.js": "4d7561b1d45a284b015b5e3165bee4ea2a4f0076c57e14632b9f76946da256af",
  "./js/bible-downloads.js": "1e3d745438ca12e6c95998b240323dedf1cf334c2939db74066cf235f684719b",
  "./js/content.js": "e46ac71124b0b0b356fa2f6887b744e87a34525e1d4c1fdef32a763666de67ec",
  "./js/notes.js": "19a7c289292a2bf363f5467d03ffb5dbd1df4405e945a73fce9e6a568378b305",
  "./js/slides.js": "ec471d2f3c6ec18d0a89d86c37709ddff6e252301c82698bccb83d57d198c56b",
  "./js/slides-deck.js": "35d582b395255a0edf599de0e2a1eb8dd518002001209be89a169e1bf641f8b8",
  "./js/stream.js": "7c22dc692114b29f2b199afb1b27e6c7aae111f0cc8a5873ca5362bb7b988d1d",
  "./js/stream-deck.js": "5c6a73a8a03a66c8034be204638c407b3f0b579a5834fd5c2d69650e1970c2c6",
  "./js/remote-operator.js": "38270c00ab8a9ab9645d8526c5e41bde62d207d84ed5f2a6e791473768f88ecb",
  "./js/cloud-transport.js": "f81daf0454de480582dd6c9d2bb52b608da0dbdfb63f830d3be65b93c05f7dd6",
  "./js/cloud-remote-session.js": "bd135f318e1af2dcdabae439de73817c326825936b45030d1e08d27baa86401b",
  "./js/cloud-remote-operator.js": "093ae9349bf999ccbbff0d8e99840b9bc8755e25dbcd123589da975effd06bff",
  "./js/rehearsal.js": "f7dde0cddd9987ac73bd74edc2e0e5d245b65d422a5f6da74b27ce819d5d4f5d",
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
  "./data/content-catalog.json": "74795c7c29f1b64e3deceae62d938669b9891e3bbe801cad4e7bd3d3fa4c3cbc",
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
  "./community.html": "d2f12faa9f1e0207b6ba8e9eda2b5df19b98ddcce02b78107abd88ca1ce2dd39",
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
  // Let the browser negotiate video ranges. Never put the promotional film in the worship library.
  if (url.pathname.endsWith('/images/landing/android-launch.mp4')) return;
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
