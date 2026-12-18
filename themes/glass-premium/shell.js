import {setupShell} from "../shared.js";

const key = "orbit-premium-optics-v1";
export const controls = {
  variant: ["Aspect", ["Clear","Dark","Tinted"], "Clear"],
  quality: ["Qualité graphique", ["Performance","Équilibré","Ultra"], "Équilibré"],
  transparency: ["Transparence", 100, 50], refraction: ["Réfraction", 100, 55],
  highlight: ["Reflet", 100, 55], blur: ["Flou", 18, 14], saturation: ["Saturation", 200, 160],
  border: ["Lumière du bord", 100, 35], color: ["Teinte", "color", "#88888f"],
  adapt: ["Accorder la teinte à la jaquette", "checkbox", true],
  motion: ["Animer les interactions", "checkbox", true],
  solid: ["Réduire la transparence", "checkbox", false]
};
export function preferences(saved = {}) {
  const values = {};
  for (const [id,[,type,fallback]] of Object.entries(controls)) {
    const v=saved?.[id];
    if(Array.isArray(type)) values[id]=type.includes(v)?v:fallback;
    else if(typeof type==="number") values[id]=Number.isFinite(v)?Math.max(0,Math.min(type,v)):fallback;
    else if(type==="color") values[id]=/^#[a-f0-9]{6}$/i.test(v)?v:fallback;
    else values[id]=typeof v==="boolean"?v:fallback;
  }
  return values;
}

// Rounded rectangle distance field adapted from Shu Ding (MIT, LICENSE.txt).
// Neutral red/green leave the center stationary; edge normals bend the backdrop.
export function lensPixels(size) {
  const buf=new Uint8ClampedArray(size*size*4), radius=.13;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const u=(x+.5)/size-.5,v=(y+.5)/size-.5;
    const dx=Math.abs(u)-.5+radius,dy=Math.abs(v)-.5+radius;
    const ax=Math.max(dx,0),ay=Math.max(dy,0),length=Math.hypot(ax,ay);
    const depth=radius-length-Math.min(Math.max(dx,dy),0);
    const t=Math.max(0,Math.min(1,depth/.11));
    const bend=Math.pow(1-t,2)*120;
    const nx=length?ax/length:Number(dx>=dy),ny=length?ay/length:Number(dy>dx);
    buf.set([128+Math.sign(u)*nx*bend,128+Math.sign(v)*ny*bend,128,255],4*(y*size+x));
  }
  return buf;
}
function lens(){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("width","0");svg.setAttribute("height","0");svg.style.position="absolute";
  svg.setAttribute("aria-hidden","true");
  svg.innerHTML='<defs><filter id="orbit-premium-lens" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage x="0%" y="0%" width="100%" height="100%" preserveAspectRatio="none" result="edge"/><feDisplacementMap in="SourceGraphic" in2="edge" xChannelSelector="R" yChannelSelector="G"/></filter></defs>';
  const images=new Map();
  return {svg,apply(size,strength){
    if(!images.has(size)){
      const c=document.createElement("canvas");c.width=c.height=size;
      c.getContext("2d").putImageData(new ImageData(lensPixels(size),size,size),0,0);
      images.set(size,c.toDataURL());
    }
    svg.querySelector("feImage").setAttribute("href",images.get(size));
    svg.querySelector("feDisplacementMap").setAttribute("scale",String(strength));
  }};
}
function settings(values,change,reset){
  const panel=document.createElement("section");panel.className="settings-section gp-settings";
  panel.innerHTML='<h3>Liquid Glass Premium</h3><div class="gp-sample"><span>Aperçu du verre</span></div>';
  for(const [id,[title,type]] of Object.entries(controls)){
    const row=document.createElement("label"), label=document.createElement("span");
    row.className="gp-control";label.textContent=title;
    const el=document.createElement(Array.isArray(type)?"select":"input");
    if(Array.isArray(type))type.forEach(x=>el.add(new Option(x,x)));
    else if(typeof type==="number"){el.type="range";el.min=0;el.max=type;}
    else el.type=type;
    el.name=id;
    row.append(label,el);
    if(el.type==="range")row.append(document.createElement("output"));
    el.oninput=()=>change(id,el.type==="checkbox"?el.checked:el.type==="range"?Number(el.value):el.value);
    panel.append(row);
  }
  const button=document.createElement("button");button.type="button";button.className="btn";button.textContent="Restaurer les réglages du verre";button.onclick=reset;panel.append(button);
  document.getElementById("theme-grid").closest("section").after(panel);
  function paint(v){for(const el of panel.querySelectorAll("[name]")){
    if(el.type==="checkbox")el.checked=v[el.name];else el.value=v[el.name];
    if(el.type==="range")el.nextElementSibling.value=el.value+(el.name==="blur"?" px":" %");
  }}
  paint(values);return {panel,paint};
}
export default {id:"glass-premium",name:"Liquid Glass Premium",menuLayout:"cards-row",libraryLayout:"poster-grid",navigation:"gear",
  components:{intro:"fade",menu:"cards",library:"posters",settings:"drawer",transitions:"spring"},
  mount(context){
    setupShell(context,this);
    const root=context.root, stop=new AbortController(), signal=stop.signal;
    let v=preferences(), artwork="", frame=0, last;
    try{v=preferences(JSON.parse(localStorage.getItem(key)));}catch{}
    const optics=lens();document.body.append(optics.svg);
    const transparency=matchMedia("(prefers-reduced-transparency: reduce)"),motion=matchMedia("(prefers-reduced-motion: reduce)");
    const prop=(k,val)=>root.style.setProperty("--gp-"+k,val);
    const ui=settings(v,(id,val)=>{v[id]=val;commit();},()=>{v=preferences();commit();});
    function commit(){try{localStorage.setItem(key,JSON.stringify(v));}catch{}apply();}
    function apply(){
      const solid=v.solid||transparency.matches, idle=document.hidden||!document.hasFocus();
      root.dataset.gpQuality=v.quality;root.dataset.gpQuiet=String(idle||motion.matches||!v.motion);
      root.dataset.gpVariant=v.variant;
      prop("pigment",solid?"#202024":v.variant==="Tinted"?(v.adapt&&artwork||v.color):v.variant==="Dark"?"#141418":"#ffffff");
      prop("density",(solid?100:(100-v.transparency)*(v.variant==="Clear"?.28:v.variant==="Dark"?.64:.84))+"%");
      prop("rim",v.border/100*(v.variant==="Dark"?.18/.35:1));prop("shine",v.highlight/100*(v.variant==="Dark"?.30/.55:1));
      const optical=!solid&&!idle&&v.quality!=="Performance"&&v.refraction>0&&CSS.supports("backdrop-filter","url(#orbit-premium-lens)");
      if(optical)optics.apply(v.quality==="Ultra"?256:96,v.refraction*(v.quality==="Ultra"?.48:.29));
      const base=solid||idle?"none":"blur("+Math.min(v.blur,v.quality==="Performance"?2:18)+"px) saturate("+v.saturation+"%)";
      prop("base",base);prop("optics",optical?"url(#orbit-premium-lens) "+base:base);
      ui.paint(v);
    }
    const surfaces=".section-card,.op-topbar,.op-filter-panel,.gp-sample span,.bs-actions button,.btn,.tile,.op-card-button";
    document.addEventListener("pointermove",e=>{
      if(root.dataset.gpQuiet==="true"||v.quality==="Performance")return;
      const el=e.target.closest?.(surfaces);if(!el)return;
      last=[el,e.clientX,e.clientY];if(frame)return;
      frame=requestAnimationFrame(()=>{frame=0;const [node,x,y]=last, r=node.getBoundingClientRect();
        prop("angle",Math.round(90+Math.atan2(y-r.top-r.height/2,x-r.left-r.width/2)*180/Math.PI)+"deg");});
    },{signal,passive:true});
    const sampled=new WeakMap();
    function sample(e){
      if(v.variant!=="Tinted"||!v.adapt||v.solid||transparency.matches||document.hidden)return;
      const img=e.target.closest?.(".tile,.op-card,#bs-strip button,.section-card")?.querySelector("img");
      if(!img?.naturalWidth)return;
      if(sampled.get(img)?.url!==img.currentSrc){
        try{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.drawImage(img,0,0,1,1);
          const rgb=ctx.getImageData(0,0,1,1).data;sampled.set(img,{url:img.currentSrc,color:"rgb("+Array.from(rgb.slice(0,3)).map(x=>Math.round(x*.55)).join(" ")+")"});}catch{return;}
      }
      artwork=sampled.get(img).color;prop("pigment",artwork);
    }
    for(const ev of ["focusin","pointerover"])document.addEventListener(ev,sample,{signal});
    for(const [target,ev] of [[window,"blur"],[window,"focus"],[document,"visibilitychange"],[motion,"change"],[transparency,"change"]])target.addEventListener(ev,apply,{signal});
    apply();
    return ()=>{stop.abort();cancelAnimationFrame(frame);optics.svg.remove();ui.panel.remove();
      for(const k of ["gpVariant","gpQuiet","gpQuality"])delete root.dataset[k];
      for(const k of ["pigment","density","rim","shine","base","optics","angle"])root.style.removeProperty("--gp-"+k);};
  }
};
