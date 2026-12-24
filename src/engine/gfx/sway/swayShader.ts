import { SWAY_CELL, SWAY_CELLS, SWAY_RANGE } from "./sway";
import type { Sway } from "./swayOf";
/** Pixels that are added to a picture on both sides, as room to bend. */
export const SWAY_ROOM = 26;
/** Lowest rows of a picture, they hold the thing in the ground. */
const ROOT = 3;
/** Rows a picture has at most. */
const ROWS = 1024;
/** @returns The four numbers of `swayPlace`. `column` and `row` tell where in the picture the thing stands. */
export function toSwayPlace({ x, z, give, height = 0 }: Sway, column: number, row: number): readonly number[] {
    return [x, z, height + give, Math.round(column) + Math.min(ROWS - 1, Math.max(0, Math.round(row))) / ROWS];
}
/**
 * Bends pictures row by row, in whole pixels, so that they stay pictures of pixels. A shadow bends from the foot to its tip.
 * `swayPlace` see `toSwayPlace`, `swayImage` is the place of the picture in the texture: corner and size.
 */
export const swayShader = {
    parsVertex: `
#ifdef SWAYS
uniform sampler2D swayField;
uniform vec2 swayState;
attribute vec4 swayPlace;
attribute vec4 swayImage;
flat varying vec4 vSwayImage;
flat varying vec4 vSway;
flat varying vec4 vSwayKind;
#endif
`,
    vertex: `
#ifdef SWAYS
  vec4 swayAir = textureLod( swayField, swayPlace.xy / ${(SWAY_CELL * SWAY_CELLS).toFixed(1)}, 0.0 );
  float swayOwn = fract( sin( dot( swayPlace.xy, vec2( 0.0127, 0.0783 ) ) ) * 437.58 );
  float swayTime = swayState.x * ( 0.85 + 0.3 * swayOwn ) + swayOwn * 40.0;
  vSwayImage = swayImage;
  vSwayKind = vec4( swayPlace.zw, swayOwn, swayTime );
  if ( swayPlace.z > 0.0 ) {
    // Tall trees swing slower and further. A little of it never stops.
    float tall = swayPlace.z < 1.0 ? swayImage.w : floor( swayPlace.z );
    float reach = fract( swayPlace.z ) * tall * ( 0.8 + 0.4 * swayOwn );
    vec2 lean = ( swayAir.rg * 2.0 - 256.0 / 255.0 ) * ${SWAY_RANGE.toFixed(2)};
    float own = sin( swayTime * 180.0 / ( 24.0 + tall ) ) * ( 0.012 + 0.2 * swayAir.b * swayAir.b );
    vSway = vec4( ( lean.x + own * sign( lean.x + 0.0001 ) ) * reach, lean.y * reach * 0.5, swayAir.b, swayState.y );
  }
  else {
    vSway = vec4( sin( swayTime * 41.0 ) * swayPlace.z * swayAir.a, 0.0, swayAir.a, 0.0 );
  }
#endif
`,
    parsFrag: `
#ifdef SWAYS
flat varying vec4 vSwayImage;
flat varying vec4 vSway;
flat varying vec4 vSwayKind;
float swayHash( vec2 cell ) {
  vec3 p = fract( vec3( cell.xyx ) * 0.1031 );
  p += dot( p, p.yzx + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}
#endif
`,
    // `mapPlace` takes the place of `vMapUv` in everything that follows, `swayShift` is how far the picture has moved here.
    place: `
#ifdef USE_MAP
  vec2 mapPlace = vMapUv, swayShift = vec2( 0.0 );
#ifdef SWAYS
  bool swayShowsBack = false;
  vec2 swayAtlas = vec2( textureSize( map, 0 ) );
  vec2 swayPixel = floor( vec2( vMapUv.x, 1.0 - vMapUv.y ) * swayAtlas ) - vSwayImage.xy;
  float swayRise = clamp( ( vSwayImage.w - ${ROOT.toFixed(1)} - swayPixel.y ) / vSwayImage.w, 0.0, 1.0 );
  vec2 swayFoot = vec2( floor( vSwayKind.y ), fract( vSwayKind.y ) * ${ROWS.toFixed(1)} );
  if ( vSwayKind.x >= 1.0 ) {
    // On the ground one row down is as far as two columns.
    vec2 farthest = max( swayFoot, vSwayImage.zw - swayFoot ), away = swayPixel - swayFoot;
    swayRise = min( 1.0, length( away * vec2( 1.0, 2.0 ) ) / max( farthest.x, 2.0 * farthest.y ) );
  }
  if ( vSwayKind.x > 0.0 ) {
    float curve = swayRise * sqrt( swayRise );
    swayShift = vSway.xy * curve;
    // A wave runs up through the crown, and the top comes down when it leans far over.
    swayShift.x += sin( vSwayKind.w * 6.5 - swayPixel.y * 0.21 ) * 1.5 * vSway.z * swayRise;
    swayShift.y += vSway.x * vSway.x * curve * swayRise * 0.7 / vSwayImage.w;
    // Ice pulls the ends of the branches down.
    float side = abs( swayPixel.x - swayFoot.x ) * 2.0 / vSwayImage.z;
    swayShift.y += vSwayKind.x < 1.0 ? vSway.w * 7.0 * side * side * min( 1.0, swayRise * 3.0 ) : 0.0;
    swayShift = floor( swayShift + 0.5 );
    // Tufts of leaves flutter one by one.
    vec2 tuft = floor( ( swayPixel - swayShift ) / vec2( 4.0, 3.0 ) );
    float beat = floor( vSwayKind.w * 7.0 + 9.0 * swayHash( tuft ) );
    float loose = swayHash( tuft + vec2( beat * 3.0, vSwayKind.z * 91.0 ) );
    if ( loose < 0.42 * vSway.z * min( 1.0, swayRise * 4.0 ) ) {
      swayShift.x += vSway.x < 0.0 ? -1.0 : 1.0;
    }
    float ripple = 0.5 + 0.5 * sin( vSwayKind.w * 11.0 - 0.2 * sign( vSway.x ) * swayPixel.x - 0.12 * swayPixel.y );
    swayShowsBack = swayRise > 0.3 && loose < 0.7 * ripple * smoothstep( 0.6, 1.0, vSway.z );
  }
  else {
    swayShift.x = floor( vSway.x * swayRise * 1.4 + 0.5 );
  }
  swayPixel -= swayShift;
  if ( swayPixel.x < 0.0 || swayPixel.y < 0.0 || swayPixel.x > vSwayImage.z - 0.5 || swayPixel.y > vSwayImage.w - 0.5 ) discard;
  mapPlace = ( vSwayImage.xy + swayPixel + 0.5 ) / swayAtlas;
  mapPlace.y = 1.0 - mapPlace.y;
#endif
#endif
`,
    /** After the colour is known. The back of a leaf is paler: this way one sees a gust run through the trees. */
    leaves: `
#if defined( USE_MAP ) && defined( SWAYS )
  if ( swayShowsBack ) diffuseColor.rgb = 1.5 * mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), 0.3 );
#endif
`,
};
