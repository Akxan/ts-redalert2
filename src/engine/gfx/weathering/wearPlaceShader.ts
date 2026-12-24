/**
 * Finds the wear map of a pixel. Both kinds of objects hand over the same names: `wearCell`, its place in the atlas,
 * `wearAbove`, the way to the row above it, `wearPixel`, its place in the pattern, `wearShare`, how fast it grows old,
 * `wearDetail`, how much single dots and lines stand out, and `wearGlare`, the brightness of what is white. The light
 * on models comes on top of that, in pictures it is already there. `wearHold` is the share of the snow that stays on it:
 * the colour of its owner has to be seen on every vehicle. `wearStands` is what never leaves its place, and `wearMoving`
 * a machine without a map.
 */
interface WearPlaceShader {
    readonly parsVertex: string;
    readonly vertex: string;
    readonly parsFrag: string;
    readonly place: string;
}
/** For pictures from a `TextureAtlas` whose geometry has the attribute `wearPlace`. All sizes are pixels of the picture. */
export const pictureWearShader: WearPlaceShader = {
    parsVertex: `
#if defined( WEATHERED ) || defined( CATCHES_SNOW )
attribute vec4 wearPlace;
flat varying vec4 vWearPlace;
#endif
#ifdef WEATHERED
attribute vec4 wear;
flat varying vec4 vWear;
#endif
`,
    vertex: `
#if defined( WEATHERED ) || defined( CATCHES_SNOW )
  vWearPlace = wearPlace;
#endif
#ifdef WEATHERED
  vWear = wear;
#endif
`,
    parsFrag: `
#if defined( WEATHERED ) || defined( CATCHES_SNOW )
flat varying vec4 vWearPlace;
#endif
`,
    place: `
#ifdef WEATHERED
  bool wearSolid = paletteColorIndex > 0.002, wearKnown = vWearPlace.x > -1.0e5 && ( wearSolid || wearClock.y > 0.0 );
  bool wearMoving = vWearPlace.x < -1.5e6 && wearSolid, wearStands = true;
  ivec2 wearCell, wearAbove = ivec2( 0, -1 );
  float wearShare = 0.8, wearDetail = 1.0, wearGlare = 1.0, wearHold = 1.0;
  vec2 wearPixel;
  if ( wearKnown ) {
    ivec2 size = textureSize( map, 0 ), texel = ivec2( mapPlace * vec2( size ) );
    texel.y = size.y - 1 - texel.y;
    wearCell = texel + ivec2( vWearPlace.xy );
    wearPixel = vec2( texel ) + vWearPlace.zw;
  }
#endif
`,
};
/** For instanced models with the uniforms of `modelPlaceOf`, after `dirtShader`. All sizes are voxels. One program does for all levels. */
export const modelWearShader: WearPlaceShader = {
    parsVertex: `
#ifdef INSTANCE_TRANSFORM
attribute vec4 instanceWear;
flat varying vec3 vWearNormal;
flat varying vec4 vWear;
#endif
`,
    vertex: `
#ifdef INSTANCE_TRANSFORM
  vWearNormal = normal;
  vWear = instanceWear;
#endif
`,
    parsFrag: `
#ifdef INSTANCE_TRANSFORM
#define WEATHERED 2
uniform vec4 wearModelPlace;
uniform vec3 wearModelOrigin;
uniform vec3 wearModelCells;
flat varying vec3 vWearNormal;
#endif
`,
    // A voxel ends half a voxel behind each of its faces. Its side of the model is chosen as in `ModelMapPainter`.
    place: `
#ifdef WEATHERED
  bool wearKnown = wearClock.w > 0.5 && wearModelPlace.x > -1.0e5, wearSolid = true, wearMoving = false, wearStands = false;
  ivec2 wearCell, wearAbove = ivec2( 0, 1 );
  float wearShare = 0.64, wearDetail = 0.5, wearGlare = 0.56, wearHold = 0.38;
  vec2 wearPixel;
  if ( wearKnown ) {
    vec3 point = ( vDirtPlace - wearModelOrigin ) * wearModelCells;
    vec3 face = cross( dFdx( point ), dFdy( point ) ), size = abs( face ), steep = abs( vWearNormal );
    vec3 axis = size.z > max( size.x, size.y ) ? vec3( 0.0, 0.0, 1.0 ) : size.y > size.x ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
    ivec3 voxel = ivec3( floor( point - 0.5 * sign( face ) * axis ) );
    ivec2 rows = ivec2( wearModelPlace.zw );
    ivec2 cell = steep.z >= max( steep.x, steep.y ) ? voxel.xy
      : steep.y >= steep.x ? ivec2( voxel.x, rows.x + ( vWearNormal.y > 0.0 ? 0 : rows.y ) + voxel.z )
      : ivec2( voxel.y, rows.x + ( vWearNormal.x > 0.0 ? 2 : 3 ) * rows.y + voxel.z );
    wearCell = cell + ivec2( wearModelPlace.xy );
    wearPixel = vec2( cell );
  }
#endif
`,
};
