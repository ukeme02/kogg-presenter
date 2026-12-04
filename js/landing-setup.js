/* Open the matching setup section when the app or a bookmark links to it. */
function openLinkedSetup() {
  const section = document.getElementById(location.hash.slice(1));
  if (section?.tagName === 'DETAILS') section.open = true;
}

window.addEventListener('hashchange', openLinkedSetup);
openLinkedSetup();
