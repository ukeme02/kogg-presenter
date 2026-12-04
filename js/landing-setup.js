/* Open the linked setup section. */
function openLinkedSetup() {
  const section = document.getElementById(location.hash.slice(1));
  if (section?.tagName === 'DETAILS') section.open = true;
}

window.addEventListener('hashchange', openLinkedSetup);
openLinkedSetup();
