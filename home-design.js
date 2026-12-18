// Profile data only. Theme files and the console never consume these settings.
export const sections = {
  resume: 'Reprendre', week: 'Ces 7 derniers jours',
  awards: 'Derniers trophées', upcoming: 'Prochaines sorties'
};
const keys = Object.keys(sections);
const pick = (v, values, fallback) => values.includes(v) ? v : fallback;
const list = v => Array.isArray(v) ? v : [];
const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export function palette(value) {
  if (!value || !hex(value.bg) || !hex(value.accent) || !Number.isInteger(value.opacity)
    || value.opacity < 30 || value.opacity > 100 || !['cinema','quick','still'].includes(value.motion)) return null;
  return {bg:value.bg, accent:value.accent, opacity:value.opacity, motion:value.motion};
}
export function named(value) {
  const clean = palette(value);
  const name = typeof value?.name === 'string' ? value.name.trim().slice(0,36) : '';
  return name && clean ? {...clean,name} : null;
}
export function parseTheme(text) {
  const file=JSON.parse(text);
  if(file?.format!=='orbit.desktop.theme' || file.version!==1) return null;
  return named(file.theme);
}
export function design(value) {
  const v=value||{};
  return {
    order:[...new Set([...list(v.order).filter(k=>keys.includes(k)), ...keys])],
    hidden:keys.filter(k=>list(v.hidden).includes(k)),
    sizes:Object.fromEntries(keys.map(k=>[k,pick(v.sizes?.[k],['compact','regular','large'],'regular')])),
    feature:[...new Set(list(v.feature).filter(k=>typeof k==='string' && /^(game|film|series):.{1,180}$/.test(k)))].slice(0,8),
    height:pick(v.height,['compact','regular','large'],'regular'),
    rotate:v.rotate===true, drift:v.drift!==false,
    look:palette(v.look), base:typeof v.base==='string'?v.base.slice(0,60):'',
    themes:list(v.themes).map(named).filter(Boolean).slice(0,16)
  };
}
const rgb = v => v.slice(1).match(/../g).map(c=>parseInt(c,16));
const tone = c => rgb(c).reduce((sum,n,i)=>{
  const t=n/255;
  return sum+[.2126,.7152,.0722][i]*(t<=.04045?t/12.92:((t+.055)/1.055)**2.4);
},0);
const ratio = (a,b) => (Math.max(tone(a),tone(b))+.05)/(Math.min(tone(a),tone(b))+.05);
const mix = (a,b,t) => '#'+rgb(a).map((x,i)=>Math.round(x*(1-t)+rgb(b)[i]*t).toString(16).padStart(2,'0')).join('');
export function ink(p) {
  const bg=p.bg,light=tone(bg)>.179,fg=light?'#000000':'#ffffff';
  const surface=mix(bg,light?'#ffffff':tone(bg)>.08?'#000000':fg,light ? .32 : .07);
  const raised=mix(bg,light?'#ffffff':tone(bg)>.08?'#000000':fg,light ? .52 : .13);
  function legible(c) {
    for(let n=0;n<10;n++){
      const v=mix(c,fg,n/10);
      if([bg,surface,raised].every(b=>ratio(b,v)>=4.5))return v;
    }
    return fg;
  }
  return {'--bg':bg,'--fg':fg,'--surface':surface,'--surface-2':raised,
    '--muted':legible(mix(bg,fg,.63)), '--accent':p.accent, '--ui-highlight':legible(p.accent),
    '--line':mix(bg,fg,.17),'--studio-opacity':p.opacity+'%', 'color-scheme':light?'light':'dark'};
}
