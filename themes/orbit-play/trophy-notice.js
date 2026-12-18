const params = new URLSearchParams(location.search);
const card = document.querySelector('aside');
const artworkReady = window.orbitNoticeAppearance.decorate(card, Object.fromEntries(params));
const audible = params.get('sound') === 'true';
const ready = audible ? window.orbitTrophyChime.prepare() : undefined;
let playLocal;
window.prepareTrophyMp3 = async encoded => {
  if (!audible || !card.hidden) return;
  playLocal = await window.orbitTrophyChime.decodeLocal(encoded);
  if (playLocal && params.get('tier') === 'platinum') card.classList.add('orbit-local-platinum');
};
window.presentTrophy = async () => {
  await artworkReady;
  if (ready) await Promise.race([ready, new Promise(done => setTimeout(done, 180))]);
  return new Promise(resolve => requestAnimationFrame(() => {
    if (card.hidden) {
      card.hidden = false;
      if (playLocal) playLocal(params.get('tier') === 'platinum' ? .61 : 0);
      else if (audible) window.orbitTrophyChime.play(params.get('tier'));
    }
    resolve();
  }));
};
