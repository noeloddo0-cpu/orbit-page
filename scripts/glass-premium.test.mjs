import test from "node:test";
import assert from "node:assert/strict";
import {lensPixels,preferences} from "../themes/glass-premium/shell.js";
import {shells,getShell} from "../themes/index.js";
test("only the current glass edition appears alongside the default",()=>{
  assert.equal(getShell().id,"apple-tv");
  assert.ok(shells["glass-premium"]);
  assert.equal(shells["liquid-glass"],undefined);
  assert.equal(shells["ultima-transparent"],undefined);
});
test("saved optics are bounded and invalid preferences reset",()=>{
  assert.equal(preferences({blur:500}).blur,18);
  assert.deepEqual(preferences({quality:"unknown",color:"url()",motion:null}),preferences());
  assert.equal(preferences({highlight:0}).highlight,0);
});
test("lens map keeps center neutral and displaces opposing edges symmetrically",()=>{
  const size=96,data=lensPixels(size),px=(x,y,c)=>data[(y*size+x)*4+c];
  assert.equal(px(48,48,0),128);assert.equal(px(48,48,1),128);
  assert(px(0,48,0)<40 && px(95,48,0)>215);
  assert(px(48,0,1)<40 && px(48,95,1)>215);
});
