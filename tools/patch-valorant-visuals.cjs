// valorant-visuals-v1 (Dec 2026): hooks app/site/local/valorant-visuals.mjs into the engine's stage factory.
// The module holds all the logic (shading, ambient occlusion, haze, light rig); this only adds three small edits
// to the minified bundle:
//  1. import the module
//  2. in the stage's render(): call the module's hook right after the 3D scene is drawn and before the world
//     overlay and the weapon, so ambient occlusion never darkens the weapon or the HUD layers
//  3. wrap the stage object with attachVisuals (inside the SMAA wrapper, so SMAA still runs last), handing over
//     the engine's own three.js classes; three.js is bundled with mangled names, so nothing can be imported by name
//   node tools/patch-valorant-visuals.cjs        patches both copies of BiMsX6Xn.js (safe to run twice)
const fs = require('fs'), path = require('path');
const MARK = '/* valorant-visuals-v1 */';
const SMAA_IMPORT = "import {readAntiAliasing as __aimReadAA,attachSmaa as __aimAttachSmaa} from '/local/anti-aliasing.mjs';";
const SMAA_CLASSES = '{RenderTarget:fi,ShaderMaterial:hi,BufferGeometry:Et,BufferAttribute:xt,Mesh:rn,Camera:xl,Texture:Ft,Color:_e}';
const VISUAL_CLASSES = '{RenderTarget:fi,ShaderMaterial:hi,BufferGeometry:Et,BufferAttribute:xt,Mesh:rn,Camera:xl,ExternalTexture:eE,DataTexture:Ja,PMREMGenerator:Xf,FogExp2:Wm,DirectionalLight:uc}';
const STAGE_END = 'n.contains(c.domElement)&&n.removeChild(c.domElement)}}';
const EDITS = [
  [SMAA_IMPORT, `${SMAA_IMPORT}\n${MARK}import {attachVisuals as __aimAttachVisuals} from '/local/valorant-visuals.mjs';`],
  ['b(),g?.(c,s.camera),m?.render(c,s.camera)', 'b(),__aimVisAfter?.(),g?.(c,s.camera),m?.render(c,s.camera)'],
  ['return __aimAttachSmaa({...s,renderer:c,', 'let __aimVisAfter=null;return __aimAttachSmaa(__aimAttachVisuals({...s,setAfterScene(I){__aimVisAfter=I},renderer:c,'],
  [`${STAGE_END},${SMAA_CLASSES},__aimAaMode)`, `${STAGE_END},${VISUAL_CLASSES},{tier:i.tier}),${SMAA_CLASSES},__aimAaMode)`],
];
function transform(s) {
  if (s.includes(MARK)) return s;
  for (const [a, b] of EDITS) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) {
  const p = path.join(__dirname, '..', dir, 'BiMsX6Xn.js'), before = fs.readFileSync(p, 'utf8'), after = transform(before);
  if (after !== before) fs.writeFileSync(p, after);
  console.log(after === before ? 'already patched' : 'patched', p);
}
