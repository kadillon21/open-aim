// valorant-visuals-v1 (Dec 2026): the "Enhanced" visual style (Settings > Video > Visual style).
// Saved per PC as localStorage 'aim-visual-style-v1' = 'classic' | 'enhanced' | 'enhanced-high'.
//
// What the engine already does, and this module leaves alone:
//  - map surfaces are MeshBasicMaterial x the baked lightmaps exported from the game (irradiance + SH), so the
//    sun, its shadows and the bounce light on walls and floors are baked; real-time lights never touch the map
//  - a HemisphereLight + a sun DirectionalLight (one static 4096 shadow map fitted to the map bounds) light the
//    bots and other non-map objects; ACES tone mapping and a PMREM sky environment are already on
//
// What Enhanced adds on VALORANT maps (scenes without a map are not touched):
//  1. stylized shading on the map materials: hemisphere tint + a half-Lambert "gradient" towards the sun on top
//     of the baked light, a little saturation, a soft sky sheen and sun glint (stronger on metal / glass names)
//  2. screen-space ambient occlusion: contact shadows in corners, doorways, under ledges and around boxes
//  3. distance haze: FogExp2 with a colour and density per map
//  4. light rig for bots and props: warm ground bounce on the hemisphere light, a cool rim light opposite the
//     sun, softer sun shadow edges, and a sky environment with a horizon gradient and ground bounce
//
// Classic stays exactly as before: the map shader patch is compiled out (same program cache keys as without
// this module), nothing runs per frame, and every value changed on the scene is put back.
//
// Uses the engine's own three.js classes (handed over as T), so no second copy of three.js is loaded.
import {readPotato} from './potato.mjs';

export const VISUAL_STYLE_KEY='aim-visual-style-v1';
export const VISUAL_STYLE_ACTIVE_KEY='aim-visual-style-active-v1';
export const VISUAL_TUNING_KEY='aim-visual-tuning-v1';
export const VISUAL_STYLE_EVENT='aim-visual-style-change';
export const VISUAL_STYLES=['classic','enhanced','enhanced-high'];

// AO cost per quality: buffer scale (1 = full resolution) and depth samples per pixel.
export const VISUAL_QUALITY={
 enhanced:{aoScale:.5,aoSamples:8},
 'enhanced-high':{aoScale:1,aoSamples:14}
};

// With nothing saved: Enhanced on discrete GPUs, Classic on integrated ones. Potato always means Classic.
export function readVisualStyle(storage=globalThis.localStorage,{tier='high'}={}){
 if(readPotato(storage))return 'classic';
 let saved=null;try{saved=storage?.getItem(VISUAL_STYLE_KEY)??null;}catch{}
 if(VISUAL_STYLES.includes(saved))return saved;
 return tier==='low'?'classic':'enhanced';
}

// The look. Colours are sRGB hex. Every number can be overridden from 'aim-visual-tuning-v1' (see TUNING_LIMITS).
export const BASE_LOOK={
 // haze
 fogColor:'#cdd5dc',fogDensity:.0062,fogSkyBlend:.6,
 // sky used for reflections (map sheen + PMREM environment) and the ground bounce
 zenith:'#6f9bd6',horizon:'#dbe6f0',ground:'#7a6c5e',rimColor:'#c8d8ff',
 // map shading: multipliers on the baked light for surfaces facing straight up / straight down
 skyTint:[1,1.01,1.04],groundTint:[.86,.81,.76],
 hemi:1.4,wrap:.2,saturation:.1,specular:1,glint:1,sunlit:1.6,
 // light rig for bots and props
 groundLight:.5,rim:.22,env:1,shadowRadius:2.2,shadowBias:-.0004,shadowNormalBias:.06,
 exposure:1,
 // ambient occlusion: radius in metres; aoMin is the darkest AO may get (keeps corners readable)
 aoIntensity:1.35,aoRadius:.75,aoBias:.02,aoMin:.42,aoPower:1.1,aoFadeStart:45,aoFadeEnd:75,aoTint:[1,.95,.88]
};

// Keyed by the map id used in /aim-maps (the game's internal names).
export const MAP_LOOKS={
 ascent:{fogColor:'#cbd9ea',fogDensity:.0058,zenith:'#5f96de',horizon:'#d6e6f6',ground:'#8f7a62'},              // Ascent: crisp daylight blue
 triad:{fogColor:'#cfdce8',fogDensity:.0058,zenith:'#6a9cdc',horizon:'#dbe7f2',ground:'#8c7658'},               // Haven: crisp daylight blue
 plummet:{fogColor:'#d3e0ec',fogDensity:.0066,zenith:'#5b93dc',horizon:'#dde8f2',ground:'#7c838c'},            // Summit: thin alpine air
 duality:{fogColor:'#e4cfa9',fogDensity:.0078,zenith:'#7fa8d4',horizon:'#ecd9b6',ground:'#a88458'},            // Bind: warm sandy haze
 foxtrot:{fogColor:'#dfd8bb',fogDensity:.007,zenith:'#5ea4e0',horizon:'#e6e3c8',ground:'#b09a6a'},            // Breeze: warm sandy haze
 canyon:{fogColor:'#dcc8a8',fogDensity:.0075,zenith:'#7ea6d2',horizon:'#e6d4b6',ground:'#a07e58'},             // Fracture: dusty canyon
 juliett:{fogColor:'#efc8a6',fogDensity:.0072,zenith:'#7d8fc4',horizon:'#f4cfa8',ground:'#a8765a',rimColor:'#ffd9c2'}, // Sunset: golden hour
 jam:{fogColor:'#d8d3b2',fogDensity:.0072,zenith:'#7aa3c8',horizon:'#e2dcbc',ground:'#7f7a55'},                // Lotus: humid, green-gold
 port:{fogColor:'#b9ced8',fogDensity:.0082,zenith:'#7d9fb8',horizon:'#cfdfe6',ground:'#62737d',rimColor:'#d4ecff'}, // Icebox: cool teal / slate
 infinity:{fogColor:'#a8bfc4',fogDensity:.0078,zenith:'#5f8892',horizon:'#b9ced0',ground:'#56686b',rimColor:'#cfe6ea'}, // Abyss: cool teal / slate
 pitt:{fogColor:'#b2c9df',fogDensity:.0074,zenith:'#4f7fb5',horizon:'#b9d2e6',ground:'#5c7088'},               // Pearl: deep-water blue
 bonsai:{fogColor:'#c3cbd3',fogDensity:.0068,zenith:'#7c93ab',horizon:'#cfd6dc',ground:'#6f6b68'},              // Split: overcast city
 rook:{fogColor:'#c2c7ca',fogDensity:.0078,zenith:'#8497a8',horizon:'#cfd4d6',ground:'#706a64'}                // Corrode: cold grey
};

// [min, max] for the numbers a player may override in 'aim-visual-tuning-v1'.
export const TUNING_LIMITS={
 fogDensity:[0,.05],fogSkyBlend:[0,1],hemi:[0,3],wrap:[0,.6],saturation:[-.5,.5],specular:[0,4],glint:[0,4],sunlit:[.1,10],
 groundLight:[0,3],rim:[0,2],env:[0,3],shadowRadius:[0,8],shadowBias:[-.01,.01],shadowNormalBias:[0,.5],exposure:[.4,2.5],
 aoIntensity:[0,4],aoRadius:[.1,3],aoBias:[0,.5],aoMin:[0,1],aoPower:[.3,4],aoFadeStart:[1,400],aoFadeEnd:[2,400]
};
const HEX=/^#[0-9a-f]{6}$/i,TUNING_COLORS=['fogColor','zenith','horizon','ground','rimColor'],TUNING_VIEWS=['final','ao'];

export function readVisualTuning(storage=globalThis.localStorage){
 let raw=null;try{raw=JSON.parse(storage?.getItem(VISUAL_TUNING_KEY)||'null');}catch{}
 const tuning={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return tuning;
 for(const [key,[min,max]] of Object.entries(TUNING_LIMITS)){const value=raw[key];if(typeof value==='number'&&Number.isFinite(value))tuning[key]=Math.min(max,Math.max(min,value));}
 for(const key of TUNING_COLORS)if(typeof raw[key]==='string'&&HEX.test(raw[key]))tuning[key]=raw[key].toLowerCase();
 if(TUNING_VIEWS.includes(raw.view))tuning.view=raw.view;
 return tuning;
}

export function lookForMap(mapId,tuning={}){
 const preset=mapId&&Object.prototype.hasOwnProperty.call(MAP_LOOKS,mapId)?MAP_LOOKS[mapId]:null;
 const look={...BASE_LOOK,...preset,...tuning,recognized:!!preset,view:tuning.view??'final'};
 if(look.aoFadeEnd<=look.aoFadeStart)look.aoFadeEnd=look.aoFadeStart+1;
 return look;
}

// How strongly a map material takes the sky sheen and sun glint. The exported map has no roughness or metalness,
// so the material name is the only clue. Texture-array batches have no single name and get the default.
const GLOSS=[
 [/glass|window|pane|mirror|water|ice|crystal|radianite|chrome|screen|monitor/i,1],
 [/grass|dirt|sand|soil|mud|rubble|gravel|foliage|leaf|leaves|plant|tree|bush|moss|ivy|vine|cloth|fabric|rope|carpet|rug|paper|cardboard|straw|snow|rock|cliff|plaster|stucco/i,.06],
 [/metal|steel|iron|copper|brass|gold|alumin|pipe|rail|trim|vent|duct|machine|generator|tile|marble|ceramic|polish|paint|plastic/i,.6]
];
export function glossForMaterialName(name){
 if(typeof name==='string')for(const [pattern,value] of GLOSS)if(pattern.test(name))return value;
 return .22;
}

const toLinear=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
export function hexToLinear(hex){const n=parseInt(hex.slice(1),16);return [toLinear((n>>16&255)/255),toLinear((n>>8&255)/255),toLinear((n&255)/255)];}

// ---------------------------------------------------------------------------------------------------------
// Map material shading (GLSL). Added after the engine's own lightmap patch, only when Enhanced is on.

const MAP_VERTEX_ANCHOR='#include <project_vertex>';
const MAP_LIGHT_ANCHOR='reflectedLight.indirectDiffuse *= diffuseColor.rgb;';
const MAP_OUT_ANCHOR='vec3 outgoingLight = reflectedLight.indirectDiffuse;';
const MAP_VARYINGS='varying vec3 vAimN;\nvarying vec3 vAimWP;\n';
const MAP_VERTEX=`
	{
		vec3 aimN = normal;
		vec4 aimP = vec4( transformed, 1.0 );
		#ifdef USE_BATCHING
			aimN = mat3( batchingMatrix ) * aimN;
			aimP = batchingMatrix * aimP;
		#endif
		#ifdef USE_INSTANCING
			mat3 aimIM = mat3( instanceMatrix );
			aimN /= vec3( dot( aimIM[0], aimIM[0] ), dot( aimIM[1], aimIM[1] ), dot( aimIM[2], aimIM[2] ) );
			aimN = aimIM * aimN;
			aimP = instanceMatrix * aimP;
		#endif
		vAimN = mat3( modelMatrix ) * aimN;
		vAimWP = ( modelMatrix * aimP ).xyz;
	}`;
const MAP_FRAGMENT_PARS=`uniform vec3 aimSunDir;
uniform vec3 aimSunColor;
uniform vec3 aimSkyTint;
uniform vec3 aimGroundTint;
uniform vec3 aimZenith;
uniform vec3 aimHorizon;
uniform vec3 aimGroundRef;
uniform vec4 aimShade;
uniform vec4 aimSpec;
uniform float aimGloss;
${MAP_VARYINGS}vec3 aimNormal() {
	float len = length( vAimN );
	vec3 n = len > 1e-5 ? vAimN / len : vec3( 0.0, 1.0, 0.0 );
	return gl_FrontFacing ? n : -n;
}
// Baked light x hemisphere tint x a smooth half-Lambert gradient towards the sun (the "Gradient Lambert" look).
vec3 aimShadeLight( vec3 light, vec3 n ) {
	vec3 tint = n.y >= 0.0 ? mix( vec3( 1.0 ), aimSkyTint, n.y ) : mix( vec3( 1.0 ), aimGroundTint, -n.y );
	tint = mix( vec3( 1.0 ), tint, aimShade.x );
	float w = dot( n, aimSunDir ) * 0.5 + 0.5;
	w = w * w * ( 3.0 - 2.0 * w );
	// Mostly darkens what faces away from the sun; sunlit surfaces keep their baked brightness (+25 % of the wrap at most).
	return light * tint * ( 1.0 + aimShade.y * ( w * 1.25 - 1.0 ) );
}
// Saturation, then a sky sheen (Fresnel) and a sun glint. Both fade out where the baked light is dark.
vec3 aimFinish( vec3 color, vec3 n, float baked ) {
	float luma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = max( mix( vec3( luma ), color, 1.0 + aimShade.z ), vec3( 0.0 ) );
	vec3 v = normalize( cameraPosition - vAimWP );
	vec3 r = reflect( -v, n );
	float fresnel = pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 5.0 );
	vec3 sky = mix( aimHorizon, aimZenith, clamp( r.y, 0.0, 1.0 ) );
	sky = mix( aimGroundRef, sky, smoothstep( -0.2, 0.05, r.y ) );
	float lit = clamp( baked / aimSpec.w, 0.0, 1.0 );
	float glint = pow( max( dot( r, aimSunDir ), 0.0 ), aimSpec.z ) * lit * lit;
	vec3 spec = sky * ( 0.04 + 0.96 * fresnel ) * aimSpec.x * lit + aimSunColor * glint * aimSpec.y;
	return color + spec * aimGloss;
}
`;
const MAP_LIGHT=`vec3 aimN = aimNormal();
	reflectedLight.indirectDiffuse = aimShadeLight( reflectedLight.indirectDiffuse, aimN );
	float aimBaked = dot( reflectedLight.indirectDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) );
	`;
const MAP_OUT=`
	outgoingLight = aimFinish( outgoingLight, aimN, aimBaked );`;

// Returns false (and changes nothing) when the shader is not the MeshBasicMaterial layout this patch knows.
export function patchMapShader(shader){
 const vertex=shader.vertexShader,fragment=shader.fragmentShader;
 if(typeof vertex!=='string'||typeof fragment!=='string')return false;
 if(fragment.includes('aimShadeLight'))return true;
 for(const [source,anchor] of [[vertex,MAP_VERTEX_ANCHOR],[fragment,MAP_LIGHT_ANCHOR],[fragment,MAP_OUT_ANCHOR]])if(source.split(anchor).length!==2)return false;
 shader.vertexShader=MAP_VARYINGS+vertex.replace(MAP_VERTEX_ANCHOR,MAP_VERTEX_ANCHOR+MAP_VERTEX);
 shader.fragmentShader=MAP_FRAGMENT_PARS+fragment.replace(MAP_LIGHT_ANCHOR,MAP_LIGHT+MAP_LIGHT_ANCHOR).replace(MAP_OUT_ANCHOR,MAP_OUT_ANCHOR+MAP_OUT);
 return true;
}

// One flag for every stage in this thread: the shader patch and its program cache key must always agree.
const shared={shading:false};
const SHADING_KEY='|aim-visuals-1';
const patchedMaterials=new WeakSet(),compiledAs=new WeakMap(),uniformsByRenderer=new WeakMap();
const NORMAL_BLENDING=1;

// Wraps a map material once. Safe to call again; never changes how the material compiles while Classic is on.
export function patchMapMaterial(material){
 if(!material||!material.isMeshBasicMaterial||patchedMaterials.has(material))return false;
 // Glass that multiplies what is behind it (name ends "__aimT") keeps its exact filter colour.
 if(material.blending!==NORMAL_BLENDING||material.name?.endsWith('__aimT'))return false;
 const baseCompile=material.onBeforeCompile,baseKey=material.customProgramCacheKey();
 const gloss={value:glossForMaterialName(material.name)};
 material.onBeforeCompile=function(shader,renderer){
  baseCompile.call(this,shader,renderer);
  // The uniforms are always handed over, so a program cached from an earlier Enhanced period still finds them.
  const uniforms=uniformsByRenderer.get(renderer);
  if(uniforms){Object.assign(shader.uniforms,uniforms);shader.uniforms.aimGloss=gloss;}
  if(shared.shading&&uniforms)patchMapShader(shader);
 };
 material.customProgramCacheKey=function(){return shared.shading?baseKey+SHADING_KEY:baseKey;};
 patchedMaterials.add(material);
 return true;
}

// ---------------------------------------------------------------------------------------------------------
// Ambient occlusion (GLSL): depth-only, normals rebuilt from depth, Vogel-disc samples, bilateral blur.

const NEAREST=1003,LINEAR=1006,FLOAT_TYPE=1015,RGBA_FORMAT=1023,EQUIRECT_MAPPING=303;
const CUSTOM_BLENDING=5,NO_BLENDING=0,ADD_EQUATION=100,ZERO_FACTOR=200,ONE_FACTOR=201,DST_COLOR_FACTOR=208;

const QUAD_VERTEX=`varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;
const DEPTH_GLSL=`uniform vec4 uProj; // projection[0][0], projection[1][1], near, far
float aimViewZ( float depth ) { return ( uProj.z * uProj.w ) / ( ( uProj.w - uProj.z ) * depth - uProj.w ); }
vec3 aimViewPos( vec2 uv, float depth ) { float z = aimViewZ( depth ); return vec3( ( uv * 2.0 - 1.0 ) / uProj.xy * -z, z ); }
vec2 aimPackDepth( float z01 ) { float v = clamp( z01, 0.0, 1.0 ) * 65535.0; float high = floor( v / 256.0 ); return vec2( high, v - high * 256.0 ) / 255.0; }
float aimUnpackDepth( vec2 packed ) { return ( packed.x * 65280.0 + packed.y * 255.0 ) / 65535.0; }
`;
const AO_FRAGMENT=`uniform sampler2D tDepth;
uniform vec2 uDepthTexel;
uniform vec4 uAo;   // radius (m), intensity, bias (m), largest radius on screen (fraction of height)
uniform vec2 uFade; // AO fades out between these distances (m)
varying vec2 vUv;
${DEPTH_GLSL}
float aimNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
// The centre of the depth texel under uv. A half-resolution AO pixel sits on the corner between four depth texels;
// rebuilding its position from that corner but another texel's depth draws stripes on floors and walls.
vec2 aimSnap( vec2 uv ) { return ( floor( uv / uDepthTexel + 0.25 ) + 0.5 ) * uDepthTexel; }
void main() {
	vec2 center = aimSnap( vUv );
	float depth = texture2D( tDepth, center ).r;
	if ( depth >= 1.0 ) { gl_FragColor = vec4( 1.0 ); return; }
	vec3 p = aimViewPos( center, depth );
	float dist = -p.z;
	vec2 packed = aimPackDepth( dist / uProj.w );
	if ( dist >= uFade.y ) { gl_FragColor = vec4( 1.0, packed, 1.0 ); return; }
	// Normal from depth: on each axis keep the neighbour that is closer in depth, so edges stay clean.
	vec2 dx = vec2( uDepthTexel.x, 0.0 ), dy = vec2( 0.0, uDepthTexel.y );
	vec3 right = aimViewPos( center + dx, texture2D( tDepth, center + dx ).r ) - p;
	vec3 left = p - aimViewPos( center - dx, texture2D( tDepth, center - dx ).r );
	vec3 up = aimViewPos( center + dy, texture2D( tDepth, center + dy ).r ) - p;
	vec3 down = p - aimViewPos( center - dy, texture2D( tDepth, center - dy ).r );
	vec3 n = normalize( cross( abs( right.z ) < abs( left.z ) ? right : left, abs( up.z ) < abs( down.z ) ? up : down ) );
	vec2 radiusUv = uAo.x * uProj.xy * 0.5 / dist;
	float shrink = min( 1.0, uAo.w / radiusUv.y );
	radiusUv *= shrink;
	float radius = uAo.x * shrink, r2 = radius * radius;
	float bias = uAo.z + dist * 0.0015;
	float phi = aimNoise( gl_FragCoord.xy ) * 6.2831853;
	float sum = 0.0;
	for ( int i = 0; i < AIM_AO_SAMPLES; i ++ ) {
		float t = ( float( i ) + 0.5 ) / float( AIM_AO_SAMPLES );
		float angle = float( i ) * 2.3999632 + phi;
		vec2 uv = aimSnap( center + vec2( cos( angle ), sin( angle ) ) * sqrt( t ) * radiusUv );
		vec3 v = aimViewPos( uv, texture2D( tDepth, uv ).r ) - p;
		float vv = dot( v, v );
		float falloff = max( r2 - vv, 0.0 );
		sum += falloff * falloff * falloff * max( ( dot( v, n ) - bias ) / ( vv + 0.0001 ), 0.0 );
	}
	float ao = max( 0.0, 1.0 - sum * 5.0 / ( r2 * r2 * r2 * float( AIM_AO_SAMPLES ) ) * uAo.y );
	ao = mix( ao, 1.0, smoothstep( uFade.x, uFade.y, dist ) );
	gl_FragColor = vec4( ao, packed, 1.0 );
}`;
const BLUR_FRAGMENT=`uniform sampler2D tAo;
uniform vec2 uStep;
varying vec2 vUv;
${DEPTH_GLSL}
void main() {
	vec4 center = texture2D( tAo, vUv );
	float z = aimUnpackDepth( center.gb );
	if ( z >= 0.9999 ) { gl_FragColor = center; return; }
	float sum = center.r * 0.227, weight = 0.227;
	for ( int i = 1; i <= 3; i ++ ) {
		float g = i == 1 ? 0.194 : i == 2 ? 0.122 : 0.054;
		for ( int s = -1; s <= 1; s += 2 ) {
			vec4 tap = texture2D( tAo, vUv + uStep * float( i * s ) );
			float w = g * max( 0.0, 1.0 - abs( aimUnpackDepth( tap.gb ) - z ) * 30.0 / max( z, 1e-4 ) );
			sum += tap.r * w; weight += w;
		}
	}
	gl_FragColor = vec4( sum / weight, center.gb, 1.0 );
}`;
const COMPOSITE_FRAGMENT=`uniform sampler2D tAo;
uniform sampler2D tDepth;
uniform vec2 uAoSize;
uniform vec4 uMix;  // darkest AO, curve, 1 = show the AO buffer, unused
uniform vec3 uTint; // how much of each colour channel AO removes
varying vec2 vUv;
${DEPTH_GLSL}
void main() {
	float depth = texture2D( tDepth, vUv ).r;
	if ( depth >= 1.0 ) { if ( uMix.z > 0.5 ) { gl_FragColor = vec4( 1.0 ); return; } discard; }
	float z = -aimViewZ( depth ) / uProj.w;
	// Depth-aware upsample: only AO texels at about this pixel's depth count, so AO does not bleed over edges.
	vec2 st = vUv * uAoSize - 0.5, base = floor( st ), f = st - base;
	float sum = 0.0, weight = 0.0;
	for ( int y = 0; y <= 1; y ++ ) for ( int x = 0; x <= 1; x ++ ) {
		vec4 tap = texture2D( tAo, ( base + vec2( float( x ), float( y ) ) + 0.5 ) / uAoSize );
		float w = ( x == 0 ? 1.0 - f.x : f.x ) * ( y == 0 ? 1.0 - f.y : f.y );
		w *= max( 0.0, 1.0 - abs( aimUnpackDepth( tap.gb ) - z ) * 30.0 / max( z, 1e-4 ) );
		sum += tap.r * w; weight += w;
	}
	float ao = weight > 1e-4 ? sum / weight : texture2D( tAo, vUv ).r;
	ao = max( pow( ao, uMix.y ), uMix.x );
	gl_FragColor = vec4( uMix.z > 0.5 ? vec3( ao ) : vec3( 1.0 ) - ( 1.0 - ao ) * uTint, 1.0 );
}`;

class Rect{constructor(){this.isVector4=true;this.x=this.y=this.z=this.w=0;}copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this;}}

// ---------------------------------------------------------------------------------------------------------
// The stage wrapper. `stage` is the object the engine is about to return from its stage factory; `T` holds the
// engine's three.js classes; `info.tier` is the engine's GPU tier ('high' | 'low').

export function attachVisuals(stage,T,info={}){
 try{return attach(stage,T,info);}
 catch(error){console.warn('Enhanced visuals could not start; staying on Classic.',error);return stage;}
}

function attach(stage,T,info){
 const renderer=stage.renderer,scene=stage.scene,camera=stage.camera,gl=renderer.getContext();
 const original={setMapVisual:stage.setMapVisual,mount:stage.mount,applyEnvironment:stage.applyEnvironment,prewarm:stage.prewarm,dispose:stage.dispose};
 const state={disposed:false,style:'classic',look:lookForMap(null),mapRoot:null,rootMapId:null,environmentMapId:null,active:false};
 // What the engine last set; Classic and dispose() put these back.
 const engine={fog:scene.fog,environment:scene.environment,environmentIntensity:scene.environmentIntensity,exposure:renderer.toneMappingExposure};
 // For checking from DevTools: stage.visualStats(). applied / environmentBuilds count how often work was redone.
 const stats={style:'classic',map:null,recognized:false,ao:'off',aoWidth:0,aoHeight:0,aoSamples:0,patchedMaterials:0,applied:0,environmentBuilds:0,error:null};
 stage.visualStats=()=>({...stats});

 const uniforms={
  aimSunDir:{value:[.35,.8,.48]},aimSunColor:{value:[1,.9,.78]},aimSkyTint:{value:[1,1,1]},aimGroundTint:{value:[1,1,1]},
  aimZenith:{value:[.2,.4,.8]},aimHorizon:{value:[.8,.85,.9]},aimGroundRef:{value:[.2,.18,.15]},
  aimShade:{value:[0,0,0,0]},aimSpec:{value:[0,0,48,1.6]}
 };
 uniformsByRenderer.set(renderer,uniforms);

 // ---- map materials ----
 function mapMaterials(){
  const found=new Set();
  state.mapRoot?.traverse(object=>{if(!object.isMesh)return;for(const material of Array.isArray(object.material)?object.material:[object.material])if(material&&patchedMaterials.has(material))found.add(material);});
  return found;
 }
 function patchMapMaterials(root){
  root.traverse(object=>{if(!object.isMesh)return;for(const material of Array.isArray(object.material)?object.material:[object.material])patchMapMaterial(material);});
 }
 // A material keeps its compiled program until its version changes, so say so when the mode it was built for is stale.
 function syncMapMaterials(){
  const materials=mapMaterials();stats.patchedMaterials=materials.size;
  for(const material of materials)if(compiledAs.get(material)!==shared.shading){compiledAs.set(material,shared.shading);material.needsUpdate=true;}
 }

 // ---- shadow casters: see-through surfaces and decals should not throw sun shadows on bots ----
 const casterBefore=new WeakMap();
 function syncCasters(on){
  let changed=false;
  state.mapRoot?.traverse(object=>{
   if(!object.isMesh||Array.isArray(object.material)||!object.material)return;
   const material=object.material,seeThrough=material.transparent===true||material.polygonOffset===true||material.depthWrite===false;
   if(!seeThrough)return;
   if(on){if(!casterBefore.has(object))casterBefore.set(object,object.castShadow);if(object.castShadow){object.castShadow=false;changed=true;}}
   else if(casterBefore.has(object)){if(object.castShadow!==casterBefore.get(object)){object.castShadow=casterBefore.get(object);changed=true;}casterBefore.delete(object);}
  });
  if(changed&&renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
 }

 // ---- light rig (bots and props; the map is baked) ----
 const lightBefore=new WeakMap();
 let rim=null;
 function findRig(){
  const group=scene.getObjectByName('al-environment-lights');if(!group)return null;
  let hemisphere=null,key=null;
  for(const child of group.children){if(child.isHemisphereLight)hemisphere=child;else if(child.isDirectionalLight&&child.castShadow&&child!==rim)key=child;}
  return {group,hemisphere,key};
 }
 function sunDirection(key){
  const x=key.position.x-key.target.position.x,y=key.position.y-key.target.position.y,z=key.position.z-key.target.position.z,length=Math.hypot(x,y,z);
  return length>1e-6?[x/length,y/length,z/length]:[.35,.8,.48];
 }
 function syncRig(on,look){
  const rig=findRig();
  if(!on||!rig){
   if(rig?.hemisphere&&lightBefore.has(rig.hemisphere)){rig.hemisphere.groundColor.copy(lightBefore.get(rig.hemisphere).groundColor);lightBefore.delete(rig.hemisphere);}
   if(rig?.key&&lightBefore.has(rig.key)){Object.assign(rig.key.shadow,lightBefore.get(rig.key));lightBefore.delete(rig.key);}
   if(rim){rim.removeFromParent();rim.dispose();rim=null;}
   return rig;
  }
  if(rig.hemisphere){
   if(!lightBefore.has(rig.hemisphere))lightBefore.set(rig.hemisphere,{groundColor:rig.hemisphere.groundColor.clone()});
   rig.hemisphere.groundColor.set(look.ground).multiplyScalar(look.groundLight);
  }
  if(rig.key){
   const shadow=rig.key.shadow;
   if(!lightBefore.has(rig.key))lightBefore.set(rig.key,{radius:shadow.radius,bias:shadow.bias,normalBias:shadow.normalBias});
   shadow.radius=look.shadowRadius;shadow.bias=look.shadowBias;shadow.normalBias=look.shadowNormalBias;
   // Rim: opposite the sun around the compass, a little above the horizon, no shadow.
   const sun=sunDirection(rig.key),flat=Math.hypot(sun[0],sun[2]),ax=flat>1e-3?-sun[0]/flat:1,az=flat>1e-3?-sun[2]/flat:0;
   if(look.rim>0){
    if(!rim){rim=new T.DirectionalLight(16777215,0);rim.name='aim-visuals-rim';rim.castShadow=false;}
    rim.color.set(look.rimColor);rim.intensity=rig.key.intensity*look.rim;rim.position.set(ax*86,50,az*86);rim.updateMatrixWorld();
    if(rim.parent!==rig.group){rim.removeFromParent();rig.group.add(rim);}
   }else if(rim){rim.removeFromParent();rim.dispose();rim=null;}
  }
  return rig;
 }

 // ---- sky environment for reflections on lit objects ----
 let environment=null,environmentSignature='';
 function dropEnvironment(){
  if(environment){if(scene.environment===environment.texture)scene.environment=engine.environment;environment.dispose();environment=null;}
  environmentSignature='';scene.environmentIntensity=engine.environmentIntensity;
 }
 function syncEnvironment(on,look,sun,sunColor){
  if(!on||look.env<=0||!T.PMREMGenerator||!T.DataTexture){dropEnvironment();return;}
  const signature=[look.zenith,look.horizon,look.ground,sun.map(v=>v.toFixed(3)),sunColor.map(v=>v.toFixed(3))].join('|');
  if(!environment||signature!==environmentSignature){
   const width=64,height=32,data=new Float32Array(width*height*4);
   const zenith=hexToLinear(look.zenith),horizon=hexToLinear(look.horizon),ground=hexToLinear(look.ground);
   for(let y=0;y<height;y++){
    const latitude=((y+.5)/height-.5)*Math.PI,dy=Math.sin(latitude),flat=Math.cos(latitude);
    for(let x=0;x<width;x++){
     const longitude=((x+.5)/width-.5)*2*Math.PI,dx=Math.cos(longitude)*flat,dz=Math.sin(longitude)*flat,o=(y*width+x)*4;
     const towardSun=Math.max(0,dx*sun[0]+dy*sun[1]+dz*sun[2]),glow=Math.pow(towardSun,64)*5+Math.pow(towardSun,6)*.3;
     const up=Math.pow(Math.max(0,dy),.6),below=Math.min(1,Math.max(0,-dy/.35));
     for(let c=0;c<3;c++){
      const sky=horizon[c]+(zenith[c]-horizon[c])*up,floor=horizon[c]*.85+(ground[c]-horizon[c]*.85)*below*below*(3-2*below);
      data[o+c]=(dy>=0?sky:floor)+(dy>=0?sunColor[c]*glow:0);
     }
     data[o+3]=1;
    }
   }
   const source=new T.DataTexture(data,width,height,RGBA_FORMAT,FLOAT_TYPE);
   source.mapping=EQUIRECT_MAPPING;source.magFilter=source.minFilter=LINEAR;source.generateMipmaps=false;source.needsUpdate=true;
   const generator=new T.PMREMGenerator(renderer);
   let next=null;
   try{generator.compileEquirectangularShader();next=generator.fromEquirectangular(source);}
   finally{source.dispose();generator.dispose();}
   const previous=environment;environment=next;environmentSignature=signature;stats.environmentBuilds++;
   if(previous){if(scene.environment===previous.texture)scene.environment=environment.texture;previous.dispose();}
  }
  scene.environment=environment.texture;scene.environmentIntensity=engine.environmentIntensity*look.env;
 }

 // ---- haze ----
 const fog=T.FogExp2?new T.FogExp2(16777215,BASE_LOOK.fogDensity):null;
 if(fog)fog.name='aim-visuals-haze';
 function syncFog(on,look){
  // A scene that brings its own fog keeps it.
  if(!on||!fog||engine.fog||look.fogDensity<=0){if(scene.fog===fog)scene.fog=engine.fog;return;}
  fog.color.set(look.fogColor);
  // Against a flat sky colour the haze leans towards it, so far walls fade into the sky instead of glowing.
  if(scene.background?.isColor)fog.color.lerp(scene.background,look.fogSkyBlend);
  fog.density=look.fogDensity;scene.fog=fog;
 }

 // ---- ambient occlusion ----
 const ao={geometry:null,camera:null,quad:null,aoMaterial:null,blurMaterial:null,compositeMaterial:null,targetA:null,targetB:null,
  depth:null,source:null,goodFormat:0,width:0,height:0,aoWidth:0,aoHeight:0,samples:0,scale:.5,unsupported:false,reason:null,hooked:false};
 const viewport=new Rect(),scissor=new Rect();
 function shaderMaterial(name,fragmentShader,uniformValues,defines={}){
  return new T.ShaderMaterial({name,defines,uniforms:uniformValues,vertexShader:QUAD_VERTEX,fragmentShader,depthTest:false,depthWrite:false,blending:NO_BLENDING,toneMapped:false});
 }
 function buildAo(){
  if(ao.quad)return;
  ao.geometry=new T.BufferGeometry();
  ao.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,3,0,-1,-1,0,3,-1,0]),3));
  ao.geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array([0,2,0,0,2,0]),2));
  ao.camera=new T.Camera();ao.quad=new T.Mesh(ao.geometry);ao.quad.frustumCulled=false;
  const proj={value:[1,1,.1,200]};
  ao.aoMaterial=shaderMaterial('AimVisuals.ao',AO_FRAGMENT,{tDepth:{value:null},uProj:proj,uDepthTexel:{value:[1,1]},uAo:{value:[.6,1,.02,.12]},uFade:{value:[45,75]}},{AIM_AO_SAMPLES:8});
  ao.blurMaterial=shaderMaterial('AimVisuals.aoBlur',BLUR_FRAGMENT,{tAo:{value:null},uProj:proj,uStep:{value:[0,0]}});
  ao.compositeMaterial=shaderMaterial('AimVisuals.aoComposite',COMPOSITE_FRAGMENT,{tAo:{value:null},tDepth:{value:null},uProj:proj,uAoSize:{value:[1,1]},uMix:{value:[.4,1.1,0,0]},uTint:{value:[1,.95,.88]}});
  // Multiply what is already on screen: result = scene colour x AO. Alpha is left as it is.
  Object.assign(ao.compositeMaterial,{blending:CUSTOM_BLENDING,blendEquation:ADD_EQUATION,blendSrc:DST_COLOR_FACTOR,blendDst:ZERO_FACTOR,blendSrcAlpha:ZERO_FACTOR,blendDstAlpha:ONE_FACTOR});
  const options={depthBuffer:false,stencilBuffer:false,minFilter:NEAREST,magFilter:NEAREST,generateMipmaps:false};
  ao.targetA=new T.RenderTarget(1,1,options);ao.targetB=new T.RenderTarget(1,1,options);
  ao.targetA.texture.name='AimVisuals.ao';ao.targetB.texture.name='AimVisuals.aoBlur';
 }
 function dropDepthCopy(deleteObjects=true){
  if(!ao.depth)return;
  if(deleteObjects&&!gl.isContextLost()){gl.deleteFramebuffer(ao.depth.framebuffer);gl.deleteTexture(ao.depth.glTexture);}
  ao.depth.texture.dispose();ao.depth=null;ao.source=null;ao.width=ao.height=0;
 }
 // A texture in the scene's own depth format, so the scene depth can be copied into it with one blit.
 function makeDepthCopy(width,height,format){
  const glTexture=gl.createTexture(),framebuffer=gl.createFramebuffer();
  if(!glTexture||!framebuffer){gl.deleteTexture(glTexture);gl.deleteFramebuffer(framebuffer);return null;}
  renderer.state.bindTexture(gl.TEXTURE_2D,glTexture);
  gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  renderer.state.unbindTexture();
  const packed=format===gl.DEPTH24_STENCIL8||format===gl.DEPTH32F_STENCIL8;
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,packed?gl.DEPTH_STENCIL_ATTACHMENT:gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,glTexture,0);
  const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(!complete){gl.deleteFramebuffer(framebuffer);gl.deleteTexture(glTexture);return null;}
  const texture=new T.ExternalTexture(glTexture);
  texture.name='AimVisuals.sceneDepth';texture.minFilter=texture.magFilter=NEAREST;texture.generateMipmaps=false;
  return {glTexture,framebuffer,texture,format};
 }
 function blitDepth(target,copy,width,height){
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.framebuffer);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,copy.framebuffer);
  gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 // Copies the scene's depth buffer into ao.depth (the engine's smoke effect copies it the same way). A depth blit
 // only works between identical formats, and the canvas does not always have the format it reports (ANGLE gives
 // a 24-bit depth + stencil buffer to a canvas that asked for depth only), so the first copy tries the reported
 // format and then the others, and keeps the one WebGL accepts. Returns false when none is accepted.
 function copyDepth(target,width,height){
  if(ao.depth&&(ao.width!==width||ao.height!==height||ao.source!==target.framebuffer)){if(ao.source!==target.framebuffer)ao.goodFormat=0;dropDepthCopy();}
  if(ao.depth){blitDepth(target,ao.depth,width,height);return true;}
  const formats=[ao.goodFormat,target.depthFormat,gl.DEPTH24_STENCIL8,gl.DEPTH_COMPONENT24,gl.DEPTH32F_STENCIL8,gl.DEPTH_COMPONENT32F,gl.DEPTH_COMPONENT16].filter((format,index,all)=>format&&all.indexOf(format)===index);
  for(let i=0;i<8&&gl.getError()!==gl.NO_ERROR;i++);
  for(const format of formats){
   const copy=makeDepthCopy(width,height,format);
   if(copy){
    blitDepth(target,copy,width,height);
    if(gl.getError()===gl.NO_ERROR){ao.depth=copy;ao.goodFormat=format;ao.source=target.framebuffer;ao.width=width;ao.height=height;ao.aoWidth=0;return true;}
    gl.deleteFramebuffer(copy.framebuffer);gl.deleteTexture(copy.glTexture);copy.texture.dispose();
   }
   for(let i=0;i<8&&gl.getError()!==gl.NO_ERROR;i++);
  }
  return false;
 }
 function aoOff(reason){ao.unsupported=true;ao.reason=reason;stats.ao='unavailable: '+reason;stage.setAfterScene?.(null);ao.hooked=false;}
 // Runs right after the engine draws the 3D scene and before the weapon and overlays, so those never get AO.
 function drawAo(){
  if(state.disposed||ao.unsupported||renderer.getRenderTarget()!==null||gl.isContextLost())return;
  const target=stage.sceneTarget?.();if(!target)return;
  const width=target.width,height=target.height;if(!(width>0&&height>0))return;
  buildAo();
  renderer.getViewport(viewport);renderer.getScissor(scissor);
  const scissorTest=renderer.getScissorTest(),autoClear=renderer.autoClear,look=state.look;
  try{
   renderer.setScissorTest(false);
   // 1. Copy the scene's depth buffer.
   if(!copyDepth(target,width,height)){aoOff('the scene depth buffer cannot be copied on this GPU');return;}
   const aoWidth=Math.max(1,Math.round(width*ao.scale)),aoHeight=Math.max(1,Math.round(height*ao.scale));
   if(ao.aoWidth!==aoWidth||ao.aoHeight!==aoHeight){ao.targetA.setSize(aoWidth,aoHeight);ao.targetB.setSize(aoWidth,aoHeight);ao.aoWidth=aoWidth;ao.aoHeight=aoHeight;stats.aoWidth=aoWidth;stats.aoHeight=aoHeight;}
   // 2. AO at buffer scale, 3. blur across then down, 4. multiply onto the screen.
   const projection=camera.projectionMatrix.elements,proj=ao.aoMaterial.uniforms.uProj.value;
   proj[0]=projection[0];proj[1]=projection[5];proj[2]=camera.near;proj[3]=camera.far;
   renderer.autoClear=false;
   const aoUniforms=ao.aoMaterial.uniforms;
   aoUniforms.tDepth.value=ao.depth.texture;aoUniforms.uDepthTexel.value[0]=1/width;aoUniforms.uDepthTexel.value[1]=1/height;
   aoUniforms.uAo.value[0]=look.aoRadius;aoUniforms.uAo.value[1]=look.aoIntensity;aoUniforms.uAo.value[2]=look.aoBias;aoUniforms.uAo.value[3]=.12;
   aoUniforms.uFade.value[0]=look.aoFadeStart;aoUniforms.uFade.value[1]=look.aoFadeEnd;
   renderer.setRenderTarget(ao.targetA);ao.quad.material=ao.aoMaterial;renderer.render(ao.quad,ao.camera);
   const blur=ao.blurMaterial.uniforms;
   blur.tAo.value=ao.targetA.texture;blur.uStep.value[0]=1/aoWidth;blur.uStep.value[1]=0;
   renderer.setRenderTarget(ao.targetB);ao.quad.material=ao.blurMaterial;renderer.render(ao.quad,ao.camera);
   blur.tAo.value=ao.targetB.texture;blur.uStep.value[0]=0;blur.uStep.value[1]=1/aoHeight;
   renderer.setRenderTarget(ao.targetA);renderer.render(ao.quad,ao.camera);
   const composite=ao.compositeMaterial.uniforms,showBuffer=look.view==='ao';
   composite.tAo.value=ao.targetA.texture;composite.tDepth.value=ao.depth.texture;composite.uAoSize.value[0]=aoWidth;composite.uAoSize.value[1]=aoHeight;
   composite.uMix.value[0]=look.aoMin;composite.uMix.value[1]=look.aoPower;composite.uMix.value[2]=showBuffer?1:0;
   composite.uTint.value[0]=look.aoTint[0];composite.uTint.value[1]=look.aoTint[1];composite.uTint.value[2]=look.aoTint[2];
   ao.compositeMaterial.blending=showBuffer?NO_BLENDING:CUSTOM_BLENDING;
   renderer.setRenderTarget(null);
   // The screen's viewport is in CSS pixels; the buffers above are in device pixels.
   const ratio=renderer.getPixelRatio();renderer.setViewport(0,0,width/ratio,height/ratio);
   ao.quad.material=ao.compositeMaterial;renderer.render(ao.quad,ao.camera);
   stats.ao='on';
  }finally{
   renderer.setRenderTarget(null);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.autoClear=autoClear;
  }
 }
 function afterScene(){
  try{drawAo();}
  catch(error){aoOff(String(error?.message??error));console.warn('Ambient occlusion turned off after an error.',error);}
 }
 function syncAo(on,look){
  const quality=VISUAL_QUALITY[state.style]??VISUAL_QUALITY.enhanced;
  const want=on&&!ao.unsupported&&look.aoIntensity>0&&typeof stage.setAfterScene==='function'&&typeof stage.sceneTarget==='function'&&!!T.ExternalTexture
   &&renderer.capabilities?.reversedDepthBuffer!==true;
  if(want){
   buildAo();ao.scale=quality.aoScale;
   if(ao.samples!==quality.aoSamples){ao.samples=quality.aoSamples;ao.aoMaterial.defines.AIM_AO_SAMPLES=quality.aoSamples;ao.aoMaterial.needsUpdate=true;}
   stats.aoSamples=ao.samples;
  }
  if(want!==ao.hooked){stage.setAfterScene?.(want?afterScene:null);ao.hooked=want;}
  if(!want&&!ao.unsupported)stats.ao='off';
 }

 // ---- everything, from the saved style: safe to call at any time ----
 function apply(){
  if(state.disposed)return;
  const storage=globalThis.localStorage;
  state.style=readVisualStyle(storage,{tier:info.tier});
  const mapId=state.rootMapId??state.environmentMapId,look=lookForMap(mapId,readVisualTuning(storage));
  const on=state.style!=='classic'&&!!mapId;
  state.look=look;state.active=on;
  shared.shading=state.style!=='classic';
  const rig=syncRig(on,look);
  const sun=rig?.key?sunDirection(rig.key):[.35,.8,.48],sunColor=rig?.key?[rig.key.color.r,rig.key.color.g,rig.key.color.b]:[1,.9,.78];
  if(on){
   const set=(target,values)=>{for(let i=0;i<values.length;i++)target.value[i]=values[i];};
   set(uniforms.aimSunDir,sun);set(uniforms.aimSunColor,sunColor);set(uniforms.aimSkyTint,look.skyTint);set(uniforms.aimGroundTint,look.groundTint);
   set(uniforms.aimZenith,hexToLinear(look.zenith));set(uniforms.aimHorizon,hexToLinear(look.horizon));set(uniforms.aimGroundRef,hexToLinear(look.ground).map(v=>v*.6));
   set(uniforms.aimShade,[look.hemi,look.wrap,look.saturation,0]);set(uniforms.aimSpec,[.5*look.specular,.9*look.glint,48,look.sunlit]);
  }
  syncMapMaterials();syncCasters(on);syncFog(on,look);
  try{syncEnvironment(on,look,sun,sunColor);}catch(error){dropEnvironment();console.warn('Enhanced visuals: sky environment skipped.',error);}
  // The engine only tone-maps scenes that have a map; leave its choice, scale its exposure.
  renderer.toneMappingExposure=on&&renderer.toneMapping!==0?engine.exposure*look.exposure:engine.exposure;
  syncAo(on,look);
  stats.style=state.style;stats.map=mapId??null;stats.recognized=look.recognized;stats.applied++;
  // The settings page reads this to show which style is in use when nothing was picked by hand.
  try{if(storage?.getItem(VISUAL_STYLE_ACTIVE_KEY)!==state.style)storage?.setItem(VISUAL_STYLE_ACTIVE_KEY,state.style);}catch{}
 }
 function safely(label,work){try{work();stats.error=null;}catch(error){stats.error=label+': '+String(error?.message??error);console.warn('Enhanced visuals: '+label+' failed.',error);}}

 stage.setMapVisual=function(root){
  const value=original.setMapVisual.apply(this,arguments);
  safely('map',()=>{
   syncCasters(false);
   state.mapRoot=root??null;state.rootMapId=typeof root?.name==='string'&&root.name.startsWith('map:')?root.name.slice(4):null;
   if(root)patchMapMaterials(root);
   apply();
  });
  return value;
 };
 stage.mount=function(){
  const value=original.mount.apply(this,arguments);
  safely('scene',()=>{engine.fog=scene.fog;apply();});
  return value;
 };
 stage.applyEnvironment=function(environmentSettings){
  // Hand the engine its own environment back first, so it never disposes or keeps ours.
  if(environment&&scene.environment===environment.texture)scene.environment=engine.environment;
  const value=original.applyEnvironment.apply(this,arguments);
  safely('environment',()=>{
   engine.environment=scene.environment;engine.exposure=renderer.toneMappingExposure;
   state.environmentMapId=typeof environmentSettings?.map==='string'&&environmentSettings.map?environmentSettings.map:null;
   apply();
  });
  return value;
 };
 stage.prewarm=async function(){
  const value=await original.prewarm?.apply(this,arguments);
  // Compile the AO shaders now, not on the first frame of the round.
  if(!state.disposed&&ao.hooked)afterScene();
  return value;
 };
 const onChange=()=>safely('style change',apply);
 // The haze colour follows the sky: refresh once a newly picked sky has loaded.
 const onSky=()=>{const ready=stage.skyReady?.();if(ready?.then)ready.then(()=>safely('sky',apply),()=>{});else safely('sky',apply);};
 addEventListener(VISUAL_STYLE_EVENT,onChange);addEventListener('aim-potato-change',onChange);addEventListener('aim-sky-change',onSky);
 stage.dispose=function(){
  if(!state.disposed){
   state.disposed=true;
   removeEventListener(VISUAL_STYLE_EVENT,onChange);removeEventListener('aim-potato-change',onChange);removeEventListener('aim-sky-change',onSky);
   safely('dispose',()=>{
    stage.setAfterScene?.(null);ao.hooked=false;
    syncCasters(false);syncRig(false,state.look);syncFog(false,state.look);dropEnvironment();renderer.toneMappingExposure=engine.exposure;
    dropDepthCopy();
    ao.targetA?.dispose();ao.targetB?.dispose();ao.geometry?.dispose();
    for(const material of [ao.aoMaterial,ao.blurMaterial,ao.compositeMaterial])material?.dispose();
    uniformsByRenderer.delete(renderer);state.mapRoot=null;
   });
  }
  return original.dispose.apply(this,arguments);
 };
 safely('start',apply);
 onSky();
 return stage;
}
