/**
 * Snow on trees, and on everything that is built as long as `weathering` is off. `TextureAtlas` tells for every pixel
 * how well snow holds there, and bright places count as upper sides, because the light in the pictures comes from above.
 * 0 to 1, for the whole battlefield. The weather sets it.
 */
export const snowCover = { value: 0 };
/** What the picture shows. Leaves are darker than roofs and hold snow anyway. */
export enum SnowHold {
    None,
    Roofs,
    Leaves,
    /** Moves and shakes off the snow, but rusts like the building it belongs to. */
    Machine,
    /** A piece of a bridge. The road on it does not rust, and goes on where the picture ends. */
    Road,
    /** Loose stones and crystals. They stick out of the snow and only wear a thin cap of it. */
    Stones
}
/** Brightness from where on a place holds some snow, and where it holds the most. No side of a stone is ever that bright. */
export const SNOW_LIGHT = { leaves: "0.004, 0.09", roofs: "0.05, 0.42", stones: "2.0, 3.0" };
/** How much of the snow stays on a stone, against 1 for everything else. */
export const SNOW_ON_STONES = 0.22;
export const snowCoverShader = {
    parsVertex: `
#ifdef CATCHES_SNOW
varying vec2 vSnowPixel;
#endif
`,
    // The grid is fixed to the map, so that the lumps stay where they are when the view moves.
    vertex: `
#ifdef CATCHES_SNOW
  vec3 snowPlace = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
  vSnowPixel = ( mat3( viewMatrix ) * snowPlace ).xy * SNOW_PIXELS;
#endif
`,
    parsFrag: `
#ifdef CATCHES_SNOW
uniform float snowCover;
varying vec2 vSnowPixel;
float snowNoise( vec2 cell ) {
  vec3 p = fract( vec3( cell.xyx ) * 0.1031 );
  p += dot( p, p.yzx + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}
#endif
`,
    // Machines shake the snow off. Lamps and signs between the trees have a wear map, see `weatheringShader`.
    // Colours are linear here. Player colours are indices 16 to 31, only a thin edge of snow may lie on them.
    frag: `
#ifdef CATCHES_SNOW
  float snowHold = sampledDiffuseColor.g * 255.0;
#ifdef WEATHERED
  if ( vWearPlace.x > -0.5e6 ) snowHold = 0.0;
#else
  if ( vWearPlace.x < -1.5e6 ) snowHold = 0.0;
#endif
  if ( snowCover > 0.0 && snowHold > 0.5 ) {
    float snowLight = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
    float snowIndex = floor( paletteColorIndex * 255.0 + 0.5 );
    float snowEdge = max( 0.0, snowHold - 127.0 ) / 128.0;
    float snowRoof = snowIndex > 15.5 && snowIndex < 31.5 ? 0.0
      : 0.72 * smoothstep( SNOW_LIGHT, snowLight ) * ( 0.45 + 0.55 * smoothstep( 40.0, 100.0, snowHold ) );
    vec2 snowPixel = floor( vSnowPixel ) + vec2( - swayShift.x, swayShift.y );
    float snowLump = 0.65 * snowNoise( floor( snowPixel / vec2( 4.0, 2.0 ) ) ) + 0.35 * snowNoise( snowPixel );
    if ( max( snowEdge, snowRoof ) + 0.34 * ( snowLump - 0.5 ) > 1.05 - 0.75 * SNOW_SHARE * snowCover ) {
      float snowTone = floor( clamp( 0.25 + 1.1 * sqrt( snowLight ) + 0.3 * snowEdge, 0.0, 1.0 ) * 5.0 ) / 5.0;
      diffuseColor.rgb = mix( vec3( 0.246, 0.352, 0.440 ), vec3( 0.871, 0.922, 0.939 ), snowTone );
    }
  }
#endif
`,
};
