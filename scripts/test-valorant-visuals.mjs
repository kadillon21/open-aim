// node --test scripts/test-valorant-visuals.mjs
// The parts of app/site/local/valorant-visuals.mjs that run without a GPU: saved-style and tuning readers,
// per-map looks, and the map shader patch with its program cache key.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as visuals from '../app/site/local/valorant-visuals.mjs';

const storage=values=>({getItem:key=>values[key]??null});
const BASIC_SHADER=()=>({
 vertexShader:'void main(){\n#include <begin_vertex>\n#include <project_vertex>\n}',
 fragmentShader:'void main(){\nreflectedLight.indirectDiffuse *= diffuseColor.rgb;\nvec3 outgoingLight = reflectedLight.indirectDiffuse;\n}'
});

test('style: saved choice wins, the GPU tier picks the default, Potato forces Classic',()=>{
 assert.equal(visuals.readVisualStyle(storage({}),{tier:'high'}),'enhanced');
 assert.equal(visuals.readVisualStyle(storage({}),{tier:'low'}),'classic');
 assert.equal(visuals.readVisualStyle(storage({[visuals.VISUAL_STYLE_KEY]:'enhanced-high'}),{tier:'low'}),'enhanced-high');
 assert.equal(visuals.readVisualStyle(storage({[visuals.VISUAL_STYLE_KEY]:'something else'}),{tier:'high'}),'enhanced');
 assert.equal(visuals.readVisualStyle(storage({[visuals.VISUAL_STYLE_KEY]:'enhanced','aim-potato-v1':'on'}),{tier:'high'}),'classic');
 assert.equal(visuals.readVisualStyle({getItem(){throw new Error('blocked');}},{tier:'high'}),'enhanced');
});

test('tuning: numbers are clamped, colours must be #rrggbb, everything else is dropped',()=>{
 const saved=JSON.stringify({aoIntensity:99,fogDensity:-1,fogColor:'#ABCDEF',zenith:'red',view:'ao',wrap:'0.3',unknown:1,exposure:Infinity});
 assert.deepEqual(visuals.readVisualTuning(storage({[visuals.VISUAL_TUNING_KEY]:saved})),{fogDensity:0,aoIntensity:4,fogColor:'#abcdef',view:'ao'});
 for(const bad of ['not json','[1,2]','null','7'])assert.deepEqual(visuals.readVisualTuning(storage({[visuals.VISUAL_TUNING_KEY]:bad})),{});
 assert.deepEqual(visuals.readVisualTuning(storage({})),{});
});

test('looks: every preset only overrides known settings, unknown maps get the neutral look',()=>{
 for(const [mapId,preset] of Object.entries(visuals.MAP_LOOKS)){
  for(const key of Object.keys(preset))assert.ok(key in visuals.BASE_LOOK,`${mapId}.${key}`);
  const look=visuals.lookForMap(mapId);
  assert.equal(look.recognized,true);
  for(const key of ['fogColor','zenith','horizon','ground','rimColor'])assert.match(look[key],/^#[0-9a-f]{6}$/,`${mapId}.${key}`);
  for(const [key,[min,max]] of Object.entries(visuals.TUNING_LIMITS))assert.ok(look[key]>=min&&look[key]<=max,`${mapId}.${key}`);
 }
 const neutral=visuals.lookForMap('no-such-map');
 assert.equal(neutral.recognized,false);assert.equal(neutral.fogColor,visuals.BASE_LOOK.fogColor);
 assert.equal(visuals.lookForMap('constructor').recognized,false);
 assert.equal(visuals.lookForMap(null).view,'final');
 const tuned=visuals.lookForMap('duality',{fogDensity:.01,aoFadeStart:90,aoFadeEnd:20});
 assert.equal(tuned.fogDensity,.01);assert.equal(tuned.fogColor,visuals.MAP_LOOKS.duality.fogColor);assert.ok(tuned.aoFadeEnd>tuned.aoFadeStart);
});

test('gloss: material names decide how much sheen a surface takes',()=>{
 assert.equal(visuals.glossForMaterialName('WindowFrameKit_0_Panes_MI'),1);
 assert.equal(visuals.glossForMaterialName('ARamp_0_M0_Metal_Trim_MI'),.6);
 assert.equal(visuals.glossForMaterialName('Grass_1_ChunkSMLA'),.06);
 assert.equal(visuals.glossForMaterialName('StoneBrickWall_B_M0_MI'),.22);
 assert.equal(visuals.glossForMaterialName(''),.22);assert.equal(visuals.glossForMaterialName(undefined),.22);
});

test('colours: sRGB hex to linear',()=>{
 assert.deepEqual(visuals.hexToLinear('#000000'),[0,0,0]);
 assert.deepEqual(visuals.hexToLinear('#ffffff'),[1,1,1]);
 const [r,g,b]=visuals.hexToLinear('#804020');
 assert.ok(Math.abs(r-.2159)<1e-3&&Math.abs(g-.0513)<1e-3&&Math.abs(b-.0144)<1e-3);
});

test('shader patch: applies once, and leaves a shader it does not recognize untouched',()=>{
 const shader=BASIC_SHADER();
 assert.equal(visuals.patchMapShader(shader),true);
 assert.match(shader.vertexShader,/vAimWP = \( modelMatrix \* aimP \)\.xyz;/);
 assert.match(shader.fragmentShader,/aimShadeLight\( reflectedLight\.indirectDiffuse, aimN \);\n[^]*reflectedLight\.indirectDiffuse \*= diffuseColor\.rgb;/);
 assert.match(shader.fragmentShader,/vec3 outgoingLight = reflectedLight\.indirectDiffuse;\n\toutgoingLight = aimFinish\(/);
 const once=shader.fragmentShader;
 assert.equal(visuals.patchMapShader(shader),true);assert.equal(shader.fragmentShader,once);
 for(const broken of [{vertexShader:'void main(){}',fragmentShader:BASIC_SHADER().fragmentShader},{vertexShader:BASIC_SHADER().vertexShader,fragmentShader:'void main(){}'},{}]){
  const before=JSON.stringify(broken);
  assert.equal(visuals.patchMapShader(broken),false);assert.equal(JSON.stringify(broken),before);
 }
});

test('map materials: wrapped once; Classic keeps the original program key and shader',()=>{
 const calls=[];
 const material={isMeshBasicMaterial:true,blending:1,name:'Metal_Trim_MI',
  onBeforeCompile(shader){calls.push('engine');Object.assign(shader,BASIC_SHADER());},
  customProgramCacheKey(){return 'ENGINE-KEY';}};
 assert.equal(visuals.patchMapMaterial(material),true);
 assert.equal(visuals.patchMapMaterial(material),false,'already wrapped');
 // No stage is attached in this test, so the shared style is Classic.
 assert.equal(material.customProgramCacheKey(),'ENGINE-KEY');
 const shader={uniforms:{}};
 material.onBeforeCompile(shader,{});
 assert.deepEqual(calls,['engine']);
 assert.deepEqual(shader.uniforms,{});
 assert.equal(shader.fragmentShader,BASIC_SHADER().fragmentShader);
 const plain=()=>({onBeforeCompile(){},customProgramCacheKey(){return '';}});
 assert.equal(visuals.patchMapMaterial({...plain(),isMeshBasicMaterial:true,blending:4,name:'Glass'}),false,'multiply-blended glass');
 assert.equal(visuals.patchMapMaterial({...plain(),isMeshBasicMaterial:true,blending:1,name:'Pane__aimT'}),false,'transmittance glass');
 assert.equal(visuals.patchMapMaterial({...plain(),isMeshStandardMaterial:true,blending:1}),false,'lit materials already react to lights');
 assert.equal(visuals.patchMapMaterial(null),false);
});

test('attachVisuals never breaks the stage: a stage it cannot use is returned as is',()=>{
 const stage={};
 const warn=console.warn;console.warn=()=>{};
 try{assert.equal(visuals.attachVisuals(stage,{},{tier:'high'}),stage);}finally{console.warn=warn;}
 assert.deepEqual(Object.keys(stage),[]);
});
