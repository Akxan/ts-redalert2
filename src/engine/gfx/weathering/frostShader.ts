import { SurfaceKind } from "./SurfaceKind";
import { Tone } from "./weathering";
import { LONGEST_RUN } from "./wearFormat";
const ramp = `${Tone.Snow}.0`;
/**
 * Ice on what stands in freezing rain, for `weathering.frost`. It covers roofs first, runs down from the ledges
 * and hangs there in teeth of three columns. Vehicles have a map as well, but there the row above has a higher number.
 */
export const frostShader = {
    /** Parts of `weatheringShader`. */
    parsBuilt: `
uniform vec4 wearFrost;
`,
    built: `
  if ( wearFrost.x > 0.01 && wearKnown && wearSolid && wearAbove.y < 0 && ( wearKind > ${SurfaceKind.None}.5 || wearLight < 0.35 ) ) {
    float depth = wearFrost.x * ( wearIsRoof ? 1.4 : 1.15 ) - 0.5 * wearLump.g - 0.2 * wearLump.r - ( wearIsRoof ? 0.0 : 0.12 );
    if ( depth > 0.0 ) {
      // Clear ice: colours and shadows stay, what is bright or stands out catches the light of the sky.
      float film = 0.6 * wearLump.g + 0.4 * wearLump.r, vivid = max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ) - min( min( diffuseColor.r, diffuseColor.g ), diffuseColor.b );
      float sheen = 0.04 + 0.62 * wearLight * wearLight + ( wearFull && wearIsRoof && film > 0.58 ? 0.2 : 0.0 );
      diffuseColor.rgb = mix( diffuseColor.rgb, wearTone( ${ramp}, 0.3 + 0.7 * wearLight ), sheen * min( 1.0, 0.35 + 1.4 * depth ) * ( 1.0 - min( 0.85, 2.2 * vivid ) ) );
      if ( wearFull && fract( wearLump.a * 13.0 + floor( wearSky.w * 2.5 + wearLump.b * 9.0 ) * 0.618 ) < 0.004 * wearFrost.z ) diffuseColor.rgb = vec3( wearGlare );
    }
    if ( wearFull && ! wearIsRoof && wearRun > 0.5 && wearRun < ${LONGEST_RUN - 1}.5 ) {
      if ( wearLump.b < 0.24 * wearFrost.x && wearRun < 4.0 + 24.0 * fract( wearLump.b * 41.0 ) ) {
        diffuseColor.rgb = wearTone( ${ramp}, 0.38 + 0.4 * wearLight + ( fract( wearLump.b * 83.0 ) < 0.5 ? 0.14 : 0.0 ) );
      }
      vec4 tooth = wearGrainAt( vec2( floor( wearPixel.x / 3.0 ), 7.0 ) );
      float size = wearFrost.y * ( 1.0 - fract( vWear.w ) ) * ( 2.5 + 13.0 * tooth.a * tooth.a ), side = abs( mod( wearPixel.x, 3.0 ) - 1.0 );
      if ( tooth.b < 0.72 && wearRun < size * ( 1.0 - 0.5 * side ) ) {
        diffuseColor.rgb = wearTone( ${ramp}, side > 0.5 ? 0.44 : 0.98 - 0.4 * wearRun / size );
      }
      else if ( wearRun < 1.5 && wearFrost.y > 0.35 * wearLump.g + 0.1 ) {
        diffuseColor.rgb = wearTone( ${ramp}, 0.62 + 0.2 * wearLight );
      }
    }
  }
`,
    parsLeaves: `
#if defined( CATCHES_SNOW ) && ! defined( WEATHERED )
uniform vec4 wearFrost;
#endif
`,
    /** After `snowCoverShader.frag`: leaves and twigs in a coat of glass. What has a wear map belongs to `built`. */
    leaves: `
#ifdef CATCHES_SNOW
  bool frostTree = sampledDiffuseColor.g > 0.002;
#ifdef WEATHERED
  frostTree = frostTree && vWearPlace.x < -0.5e6;
#endif
  if ( wearFrost.x > 0.01 && frostTree ) {
    float frostLight = sqrt( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) );
    vec2 frostPixel = floor( vSnowPixel ) + vec2( - swayShift.x, swayShift.y );
    float frostLump = 0.6 * snowNoise( floor( frostPixel / vec2( 3.0, 2.0 ) ) ) + 0.4 * snowNoise( frostPixel );
    float frostDepth = 1.4 * frostLight + 0.7 * frostLump - 1.3 + 0.85 * wearFrost.x;
    if ( frostDepth > 0.0 ) {
      // A clear film that takes some of the green, and thick ice at the tips.
      diffuseColor.rgb = frostDepth > 0.42 ? mix( diffuseColor.rgb, vec3( 0.72, 0.85, 0.95 ) * min( 1.0, 0.3 + 1.1 * frostLight ), 0.65 )
        : mix( diffuseColor.rgb, vec3( 0.9, 1.15, 1.35 ) * frostLight * frostLight, 0.4 );
    }
  }
#endif
`,
};
