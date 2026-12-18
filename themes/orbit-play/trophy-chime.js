(() => {
  // Original Orbit chimes. No console recordings or samples.
  const standard = [[0, 587.33, .075, .32], [.085, 880, .055, .32], [.17, 1174.66, .035, .32]];
  const platinum = [[0, 440, .065, .42], [.08, 659.25, .055, .42], [.19, 987.77, .05, .50], [.29, 1318.51, .036, .58]];
  let context;
  function prepare() {
    try { context ??= new AudioContext({ latencyHint: 'interactive' }); }
    catch { return; }
    if (context.state === 'suspended') return context.resume().catch(() => {});
  }
  async function decodeLocal(encoded) {
    await prepare();
    if (!context || context.state !== 'running') return null;
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const buffer = await context.decodeAudioData(bytes.buffer);
    return offset => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => source.disconnect();
      source.start(0, Math.min(offset, buffer.duration));
    };
  }
  function play(tier) {
    prepare();
    if (!context || context.state !== 'running') return;
    const start = context.currentTime;
    for (const [delay, hz, level, decay] of tier === 'platinum' ? platinum : standard) {
      const tone = context.createOscillator();
      const envelope = context.createGain();
      const time = start + delay;
      tone.frequency.value = hz;
      envelope.gain.setValueAtTime(.0001, time);
      envelope.gain.exponentialRampToValueAtTime(level, time + .012);
      envelope.gain.exponentialRampToValueAtTime(.0001, time + decay);
      tone.connect(envelope).connect(context.destination);
      tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
      tone.start(time);
      tone.stop(time + decay + .01);
    }
  }
  window.orbitTrophyChime = { prepare, play, decodeLocal };
})();
