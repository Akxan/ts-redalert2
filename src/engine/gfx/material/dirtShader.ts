/**
 * Mud on the lower part of models, see `BatchedMesh.dirt`. It covers whole voxels and keeps
 * light and shadow of the model below it. Colours are linear here.
 */
export const dirtShader = {
    parsVertex: `
#ifdef INSTANCE_TRANSFORM
    attribute vec2 instanceDirt;
    varying vec2 vDirt;
    varying vec3 vDirtPlace;
#endif
`,
    vertex: `
  #ifdef INSTANCE_TRANSFORM
    vDirt = instanceDirt;
    vDirtPlace = position;
  #endif
`,
    parsFrag: `
#ifdef INSTANCE_TRANSFORM
varying vec2 vDirt;
varying vec3 vDirtPlace;
float dirtNoise( vec3 cell ) {
  cell = fract( cell * 0.1031 );
  cell += dot( cell, cell.zyx + 31.32 );
  return fract( ( cell.x + cell.y ) * cell.z );
}
#endif
`,
    frag: `
#ifdef INSTANCE_TRANSFORM
  float dirtDepth = vDirt.x - vDirtPlace.z;
  if ( dirtDepth > 0.0 ) {
    // Single splashes at the top, closed further down. The odd offsets keep the faces of the voxels away from the edges of the lumps.
    float dirtLump = 0.65 * dirtNoise( floor( vDirtPlace * 0.5 + 0.27 ) ) + 0.35 * dirtNoise( floor( vDirtPlace + 0.31 ) + 17.0 );
    if ( dirtDepth > 7.0 * dirtLump - 0.4 ) {
      float dirtLight = floor( 5.0 * sqrt( clamp( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 0.0, 1.0 ) ) + dirtLump ) / 5.0;
      vec3 dirtFresh = mix( vec3( 0.010, 0.006, 0.003 ), vec3( 0.105, 0.068, 0.034 ), dirtLight );
      vec3 dirtDry = mix( vec3( 0.045, 0.033, 0.020 ), vec3( 0.300, 0.228, 0.145 ), dirtLight );
      diffuseColor.rgb = mix( dirtDry, dirtFresh, vDirt.y );
    }
  }
#endif
`,
};
