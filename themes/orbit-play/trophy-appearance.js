(() => {
  const ranks = { bronze: 'Bronze', silver: 'Argent', gold: 'Or', platinum: 'Platine Orbit' };
  const assets = new URL('.', document.currentScript.src);
  function artworkUrl(icon) {
    if (typeof icon !== 'string' || !icon) return '';
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(icon)) return icon;
    if (/^\/themes\/orbit-play\/assets\/[\w/-]+\.(?:png|webp|jpe?g)$/i.test(icon) && !icon.includes('//')) {
      return new URL(icon.slice('/themes/orbit-play/'.length), assets).href;
    }
    try {
      const url = new URL(icon);
      if (url.protocol === 'https:' && ['cdn.cloudflare.steamstatic.com', 'shared.akamai.steamstatic.com'].includes(url.host)) return url.href;
    } catch { /* Missing or malformed catalogue artwork. */ }
    return '';
  }
  async function loadArtwork(src) {
    const image = new Image();
    image.alt = '';
    image.className = 'orbit-notice-art';
    image.referrerPolicy = 'no-referrer';
    image.src = src;
    let timer;
    try {
      await Promise.race([image.decode(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Image indisponible')), 5000);
      })]);
      return image;
    } finally { clearTimeout(timer); }
  }
  async function decorate(card, detail) {
    const tier = Object.hasOwn(ranks, detail.tier) ? detail.tier : 'steam';
    card.dataset.tier = tier;
    const src = artworkUrl(detail.icon);
    const art = (src && await loadArtwork(src).catch(() => null)) ||
      await loadArtwork(new URL(tier === 'steam' ? 'orbit-award.svg' : 'assets/trophies/' + tier + '.png', assets).href);
    const copy = document.createElement('div');
    copy.className = 'orbit-notice-copy';
    const line = document.createElement('div');
    line.className = 'orbit-notice-title';
    if (tier !== 'steam') {
      const cup = document.createElement('i');
      cup.className = 'orbit-notice-cup';
      cup.setAttribute('role','img');
      cup.setAttribute('aria-label', ranks[tier]);
      line.append(cup);
    }
    const title = document.createElement('strong');
    title.textContent = detail.title;
    line.append(title);
    const subtitle = document.createElement('small');
    subtitle.textContent = 'Trophée obtenu !';
    if (tier === 'steam') subtitle.append(' · Rareté indisponible');
    copy.append(line, subtitle);
    card.title = detail.game;
    card.replaceChildren(art, copy);
  }
  window.orbitNoticeAppearance = { decorate };
})();
