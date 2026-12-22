/** Shared display-only settings. Cubie identities and color keys never change. */
export type Finish = 'uv'|'frosted';
export type Interior = 'black'|'white';
export type CubeAppearance = {finish:Finish;interior:Interior;highlight:boolean;focus:boolean;palette?:Record<string,string>;style?:'stickerless'|'classic';gap?:number;reduced?:boolean};
// A restrained bonded pigment palette: distinct hues, no neon clipping.
// White is warm-neutral, yellow is rich ochre, blue and green are deep enough
// to retain useful tonal separation under an area light.
export const PREMIUM_COLORS:Record<string,string>={white:'#ECEEEB',yellow:'#F4CE19',red:'#DD243D',orange:'#EF7527',blue:'#245ED2',green:'#03B36A'};
export const DEFAULT_APPEARANCE:CubeAppearance={finish:'uv',interior:'black',highlight:true,focus:false,gap:1,style:'stickerless'};
export const LEGACY_COLORS:Record<string,string>={yellow:'#ffcf32',red:'#e9413c',green:'#20a465',white:'#f9f9f5',orange:'#ff8735',blue:'#347ae5'};
const V12_DRAFT_COLORS:Record<string,string>={white:'#E4E7E3',yellow:'#DDB936',red:'#B93948',orange:'#D47638',blue:'#3565AC',green:'#21865D'};
export const V11_COLORS:Record<string,string>={white:'#F5F5F5',yellow:'#FFDF00',red:'#EF233C',orange:'#FF781F',blue:'#005BEA',green:'#00C853'};
export function migratePalette(palette:Record<string,string>|undefined){
 if(!palette)return undefined;
 const matches=(old:Record<string,string>)=>Object.keys(old).every(k=>palette[k]?.toLowerCase()===old[k].toLowerCase());
 return matches(LEGACY_COLORS)||matches(V11_COLORS)||matches(V12_DRAFT_COLORS)?undefined:{...PREMIUM_COLORS,...palette};
}
export function normalizeAppearance(value:Partial<CubeAppearance>|undefined):CubeAppearance {
 const v=value||{};
 return {...DEFAULT_APPEARANCE,...v,finish:v.finish==='frosted'?'frosted':'uv',interior:v.interior==='white'?'white':'black',highlight:v.highlight!==false,focus:v.focus===true,gap:Number.isFinite(v.gap)?Math.max(.975,Math.min(1.13,v.gap!)):1,palette:migratePalette(v.palette)};
}
/** Dielectric coating, not metal. Wide, restrained specular response;
 * a clear topcoat sits over a pigmented substrate. */
export const FINISH:Record<Finish,{roughness:number;clearcoat:number;clearcoatRoughness:number;specularIntensity:number;envMapIntensity:number;bumpScale:number}> = {
 uv:{roughness:.34,clearcoat:.65,clearcoatRoughness:.28,specularIntensity:.40,envMapIntensity:.64,bumpScale:0},
 frosted:{roughness:.68,clearcoat:.10,clearcoatRoughness:.62,specularIntensity:.25,envMapIntensity:.48,bumpScale:.0008}
};
