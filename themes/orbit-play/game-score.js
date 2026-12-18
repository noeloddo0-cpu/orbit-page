// Short original cues, rendered once per selection. Pitches are MIDI note numbers.
window.orbitGameScore = async function(game) {
  const title=game.n.toLowerCase();
  const cues=[
    [/hades|dead cells|blasphemous/,43,'triangle',[0,3,7,10,7,5],.76],
    [/cyberpunk|deus ex|watch dogs|portal|detroit/,39,'triangle',[0,7,10,5,12,7],.52],
    [/souls|elden ring|bloodborne|resident evil|silent hill|dead space/,38,'sine',[0,7,3,2,7,0],1.45],
    [/astro|mario|sonic|kirby|ratchet|sackboy/,60,'sine',[0,4,7,14,9,7],.67],
    [/zelda|witcher|skyrim|god of war|horizon|ghost of|red dead/,50,'triangle',[0,7,12,10,5,7],1.32],
    [/celeste|stardew|minecraft|hollow knight|animal well|tunic/,57,'sine',[0,7,14,3,10,7],1.14],
    [/gran turismo|forza|rocket league|wipeout|trackmania|gta|grand theft/,45,'triangle',[0,7,3,10,5,7],.72]
  ];
  const cue=cues.find(([pattern])=>pattern.test(title));
  if(!cue)return null;
  const [,root,wave,notes,beat]=cue;
  const rate=24000,duration=beat*16,ctx=new OfflineAudioContext(1,Math.ceil(duration*rate),rate);
  function note(pitch,start,length,level,type) {
    const osc=ctx.createOscillator(),gain=ctx.createGain(),end=start+length;
    osc.type=type;osc.frequency.value=440*2**((pitch-69)/12);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(level,start+Math.min(.18,length*.2));
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(end);
  }
  for(const [index,step] of [0,2,4,7,10,12].entries()){
    note(root+12+notes[index],step*beat,beat*2.7,.18,wave);
  }
  note(root,0,beat*7.9,.13,'sine');note(root+5,beat*8,beat*7.9,.12,'sine');
  return ctx.startRendering();
};
