/* Keep old landing bookmarks working and open the linked setup section. */
function openLinkedSetup() {
  const id = location.hash.slice(1);
  const section = document.getElementById(id);
  if (section?.tagName === 'DETAILS') {
    section.open = true;
    return;
  }
  if (!document.body.classList.contains('landing-home')) return;
  if (['display', 'phone-remote', 'obs', 'downloads'].includes(id)) location.replace('setup.html#' + id);
  else if (id === 'get' || id === 'setup') location.replace('setup.html');
  else if (id === 'demo') location.replace('tour.html#demo');
}

window.addEventListener('hashchange', openLinkedSetup);
openLinkedSetup();
