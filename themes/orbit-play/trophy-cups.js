// Metallic cup artwork is shared by the game portal and the achievement cards.
(() => {
  const names={platinum:'Platine',gold:'Or',silver:'Argent',bronze:'Bronze'};
  function icon(tier){
    const image=new Image();
    image.className='orbit-cup';
    image.alt=names[tier];
    image.title=names[tier]+' Orbit';
    image.width=400;
    image.height=503;
    image.src='/themes/orbit-play/assets/trophies/'+tier+'.png';
    return image;
  }
  function counts(result){
    const box=document.createElement('span');box.className='orbit-cup-counts';
    for(const [tier,label] of Object.entries(names)){
      const value=result.synced ? result.orbitTrophies.earned[tier] : null;
      const part=document.createElement('span');part.title=label+' Orbit · '+(value??'inconnu');
      part.append(icon(tier),document.createTextNode(String(value??'—')));box.append(part);
    }
    if(result.orbitTrophies.unclassified){
      const note=document.createElement('span');note.textContent='+'+result.orbitTrophies.unclassified;
      note.title='Succès obtenus dont la rareté est indisponible';box.append(note);
    }
    return box;
  }
  window.orbitCups={icon,counts,names,hiddenImage:'/themes/orbit-play/assets/trophies/hidden.png'};
})();
