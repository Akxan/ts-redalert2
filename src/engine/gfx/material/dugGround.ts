import * as THREE from "three";
/**
 * Ground that shells have dug, for what lies on it. The terrain of the battlefield sets this.
 * `dugPages` has two texels for every page of the map, the first one tells its layer in `dugLevels`, counted from 1.
 * Those have level, water, bare earth and soot of every cell and repeat the outermost cells of their neighbours.
 */
export const dugGround = {
    dugPages: { value: null as THREE.Texture | null },
    dugLevels: { value: null as THREE.DataArrayTexture | null },
    /** World units of a page and of a cell, cells along one side of a layer, value of untouched ground. */
    dugFormat: { value: new THREE.Vector4(1, 1, 1, 0) },
    /** How wet and muddy the ground of the whole map is, 0 to 1. */
    dugSoaked: { value: 0 },
};
/** Things like ore: a hit throws most of them away and earth over the others. */
export const dugGroundShader = {
    parsVertex: `
#ifdef LIES_LOOSE
varying vec2 vLies;
#endif
`,
    vertex: `
#ifdef LIES_LOOSE
  vLies = ( modelMatrix * vec4( position, 1.0 ) ).xz;
#endif
`,
    parsFrag: `
#ifdef LIES_LOOSE
uniform highp sampler2D dugPages;
uniform highp sampler2DArray dugLevels;
uniform highp vec4 dugFormat;
uniform float dugSoaked;
varying vec2 vLies;
vec4 dugAt( vec2 place ) {
  vec2 page = floor( place / dugFormat.x );
  ivec2 texel = ivec2( int( page.x ) * 2, int( page.y ) ), size = textureSize( dugPages, 0 );
  bool isInside = texel.x >= 0 && texel.y >= 0 && texel.x < size.x && texel.y < size.y;
  float layer = isInside ? floor( texelFetch( dugPages, texel, 0 ).r * 255.0 + 0.5 ) : 0.0;
  vec2 cell = ( place - page * dugFormat.x ) / dugFormat.y + 1.0;
  return layer < 0.5 ? vec4( dugFormat.w, 0.0, 0.0, 0.0 ) : textureLod( dugLevels, vec3( cell / dugFormat.z, layer - 1.0 ), 0.0 ) * 255.0;
}
float dugHash( vec2 cell ) {
  vec3 p = fract( vec3( cell.xyx ) * 0.1031 );
  p += dot( p, p.yzx + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}
float dugLumps( vec2 place ) {
  vec2 cell = floor( place ), part = smoothstep( 0.0, 1.0, place - cell );
  return mix( mix( dugHash( cell ), dugHash( cell + vec2( 1.0, 0.0 ) ), part.x ),
    mix( dugHash( cell + vec2( 0.0, 1.0 ) ), dugHash( cell + 1.0 ), part.x ), part.y );
}
#endif
`,
    // The lumps are fixed to the pixels of the map: a tile is 60 wide and 30 high.
    frag: `
#ifdef LIES_LOOSE
  vec4 dug = dugAt( vLies );
  float dugLevel = dug.r - dugFormat.w;
  float dugAway = max( 0.62 * smoothstep( 4.0, 20.0, - dugLevel ), 0.56 * smoothstep( 3.0, 14.0, dugLevel ) );
  vec2 dugPixel = floor( vec2( vLies.x - vLies.y, 0.5 * ( vLies.x + vLies.y ) ) * 30.0 / 256.0 );
  if ( dug.g > 3.0 || dugLumps( dugPixel / vec2( 7.0, 5.0 ) ) < dugAway ) discard;
  diffuseColor.rgb *= ( 1.0 - 0.55 * smoothstep( 8.0, 90.0, - dugLevel ) ) * ( 1.0 - 0.4 * dug.a / 255.0 );
  // Wet earth is as dark as the mud around it, stones and crystals only get a little darker. Colours are linear here.
  vec3 dugWet = vec3( 0.34, 0.38, 0.5 );
#ifdef SNOW_SHARE
  dugWet = SNOW_SHARE < 0.99 ? vec3( 0.62 ) : dugWet;
#endif
  diffuseColor.rgb *= mix( vec3( 1.0 ), dugWet, dugSoaked );
#endif
`,
};
