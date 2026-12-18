// The optional personal pack is read by Electron; the built-in tones work offline everywhere.
window.createOrbitConsoleSound = function () {
  const key='orbit-big-screen-audio-v1', levels={effects:35,ambient:12};
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'{}');
    for(const name of Object.keys(levels)) if(Number.isFinite(saved[name]))levels[name]=Math.min(100,Math.max(0,saved[name]));
  } catch {}
  let ctx, effects, bed, drones=[], active=false, foreground=false, previewTimer;
  let decoding, samples, music, loadingMusic, packChecked=false, pendingCue=0;
  let selectedGame,requested=null,ticket=0,gameTimer,voice,gameBus;
  function retireGame(){
    if(!voice)return;
    const {source,gain}=voice,now=ctx.currentTime;
    gain.gain.cancelAndHoldAtTime(now);gain.gain.linearRampToValueAtTime(0,now+.32);
    source.stop(now+.33);voice=null;
  }
  function syncGame(on){
    const id=on && selectedGame ? String(selectedGame.id) : null;
    if(id===requested)return;
    requested=id;const version=++ticket;
    clearTimeout(gameTimer);retireGame();
    if(!id)return;
    const game=selectedGame;
    gameTimer=setTimeout(async()=>{
      try{
        const bytes=await window.tracker?.gameAmbience?.(id);
        if(version!==ticket)return;
        const buffer=bytes?await ctx.decodeAudioData(new Uint8Array(bytes).buffer):await window.orbitGameScore(game);
        if(!buffer||version!==ticket)return;
        const source=ctx.createBufferSource(),gain=ctx.createGain(),now=ctx.currentTime;
        source.buffer=buffer;source.loop=true;source.connect(gain);gain.connect(gameBus);
        gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(1,now+.48);
        source.onended=()=>{source.disconnect();gain.disconnect();};
        voice={source,gain};source.start();ambiance();
      }catch{/* Leave the home ambience audible when a track cannot be decoded. */}
    },650);
  }
  function game(next,refresh=false){
    selectedGame=next;
    if(refresh)requested=null;
    ambiance();
  }
  function preparePack(){
    if(!window.tracker?.consoleSounds || decoding || !ctx)return;
    decoding=window.tracker.consoleSounds().then(async files=>{
      if(!files)return;
      const decoded=await Promise.all(Object.entries(files).map(async ([name,bytes])=>
        [name,await ctx.decodeAudioData(new Uint8Array(bytes).buffer)]));
      samples=Object.fromEntries(decoded);
    }).catch(()=>{}).finally(()=>{packChecked=true;});
  }
  function init(){
    if(!ctx){
      try{ctx=new AudioContext();}catch{return false;}
      effects=ctx.createGain();bed=ctx.createGain();
      effects.gain.value=levels.effects/100;bed.gain.value=0;
      effects.connect(ctx.destination);bed.connect(ctx.destination);
      gameBus=ctx.createGain();gameBus.connect(ctx.destination);
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    preparePack();
    return true;
  }
  function ambiance(){
    if(!ctx)return;
    const now=ctx.currentTime, on=active&&foreground&&!document.hidden&&levels.ambient>0;
    gameBus.gain.value=levels.ambient/100;
    syncGame(on);
    if(on && window.tracker?.consoleAmbience && !loadingMusic){
      loadingMusic=window.tracker.consoleAmbience().then(async bytes=>{
        if(bytes)music=await ctx.decodeAudioData(new Uint8Array(bytes).buffer);
      }).catch(()=>{}).finally(()=>{loadingMusic='ready';ambiance();});
    }
    if(on && loadingMusic && loadingMusic!=='ready')return;
    if(on && !drones.length){
      if(music){const source=ctx.createBufferSource();source.buffer=music;source.loop=true;source.connect(bed);source.start();drones=[source];}
      else drones=[110,164.81,220.3].map(freq=>{const o=ctx.createOscillator();o.frequency.value=freq;o.connect(bed);o.start();return o;});
    }
    bed.gain.cancelScheduledValues(now);
    if(!levels.ambient){bed.gain.value=0;}else bed.gain.setTargetAtTime(on&&!voice?levels.ambient/100*(music?1:.038):0,now,.10);
    if(!on){for(const o of drones)o.stop(now+(levels.ambient ? .4 : 0));drones=[];}
  }
  function tone(frequencies,duration){
    if(!levels.effects||!active)return;
    if(!init())return;const now=ctx.currentTime;
    frequencies.forEach((frequency,index)=>{
      const o=ctx.createOscillator(),gain=ctx.createGain(),start=now+index*.043;
      o.type='sine';o.frequency.setValueAtTime(frequency,start);o.frequency.exponentialRampToValueAtTime(frequency*.96,start+duration);
      gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.12,start+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      o.connect(gain);gain.connect(effects);o.start(start);o.stop(start+duration+.01);o.onended=()=>{o.disconnect();gain.disconnect();};
    });
  }
  const cues={move:[[790],.075],accept:[[440,660],.14],back:[[520,350],.12],center:[[294,440,587],.21]};
  function cue(name){
    if(!levels.effects||!active||!init())return;
    if(decoding&&!packChecked){
      const ticket=++pendingCue,at=performance.now();
      decoding.then(()=>{if(ticket===pendingCue && performance.now()-at<180)cue(name);});
      return;
    }
    if(samples?.[name]){
      const source=ctx.createBufferSource();
      source.buffer=samples[name];source.connect(effects);source.start();source.onended=()=>source.disconnect();
      return;
    }
    const fallback={dismiss:'back',launch:'accept',edge:'move'};
    tone(...cues[fallback[name]||name]);
  }
  function set(name,value){
    levels[name]=Math.max(0,Math.min(100,Number(value)||0));try{localStorage.setItem(key,JSON.stringify(levels));}catch{}
    if(ctx)effects.gain.value=levels.effects/100;
    ambiance();
  }
  document.addEventListener('visibilitychange',ambiance);
  window.addEventListener('blur',()=>{foreground=false;ambiance();});
  window.addEventListener('focus',()=>{if(active){foreground=true;ambiance();}});
  return {levels,set,cue,game,get packName(){return samples?'PS5_Sounds · AMAN':'Orbit';},
    get musicName(){return music?'PlayStation 5 Home Menu':'Orbit';},
    ready:()=>Promise.all([decoding,loadingMusic]),
    start(){active=foreground=true;init();ambiance();},
    stop(){active=foreground=false;selectedGame=null;pendingCue++;clearTimeout(previewTimer);ambiance();},
    launch(){foreground=false;ambiance();},
    preview(name){if(name==='effects'){cue('accept');return;}if(!init())return;foreground=true;ambiance();if(levels.ambient&&!music){const t=ctx.currentTime;bed.gain.setTargetAtTime(levels.ambient/100*.065,t,.12);clearTimeout(previewTimer);previewTimer=setTimeout(ambiance,1300);}}
  };
};
