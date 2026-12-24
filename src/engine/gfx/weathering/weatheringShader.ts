import { frostShader } from "./frostShader";
import { FACES_SKY } from "./SurfaceReader";
import { SurfaceKind } from "./SurfaceKind";
import { Tone, TONES, weathering, type WeatheringLevel } from "./weathering";
import { LONGEST_RUN } from "./wearFormat";
const float = (value: number) => value.toFixed(1);
const isKind = (...kinds: SurfaceKind[]) => kinds.map((kind) => `wearKind == ${float(kind)}`).join(" || ");
const tools = `
uniform sampler2D wearMap;
uniform sampler2D wearGrain;
uniform sampler2D wearTones;
uniform vec4 wearClock;
uniform vec4 wearSky;
uniform vec4 wearFlow;
flat varying vec4 vWear;
vec3 wearTone( float ramp, float light ) {
  return texelFetch( wearTones, ivec2( clamp( light * ${float(TONES)}, 0.0, ${float(TONES - 1)} ), ramp ), 0 ).rgb;
}
vec4 wearAt( ivec2 cell ) {
  return texelFetch( wearMap, cell, 0 );
}
vec4 wearGrainAt( vec2 cell ) {
  return texelFetch( wearGrain, ivec2( mod( cell + floor( vWear.w ) * vec2( 17.0, 29.0 ), 64.0 ) ), 0 );
}
// Rows below its ledge that a falling thing has reached. \`chance\` tells the columns apart, \`pause\` are the seconds between two of them.
float wearFallen( float chance, float pause ) {
  float time = mod( wearSky.w + chance * 97.0, pause );
  return 1.0 + floor( 32.0 * time * time );
}
`;
const reading = `
  bool wearFull = WEATHERED > 1 && wearClock.w > 1.5;
  vec4 wearHere = vec4( 0.0 ), wearLump = vec4( 0.0 );
  float wearKind = 0.0, wearRun = 0.0, wearUp = 0.0, wearFoot = 0.0, wearLight = 0.0, wearAge = 0.0;
  if ( wearKnown ) {
    wearHere = floor( wearAt( wearCell ) * 255.0 + 0.5 );
    // Only snow reaches beyond the outline.
    wearKnown = wearSolid || wearHere.g > 0.5;
  }
  if ( wearKnown || wearMoving ) {
    wearLight = sqrt( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) );
    wearAge = wearShare * ( 1.0 - exp( min( 0.0, vWear.x - wearClock.x ) / 24.0 ) );
  }
  if ( wearKnown ) {
    wearLump = wearGrainAt( wearPixel );
    wearKind = floor( wearHere.b / 32.0 );
    wearRun = mod( wearHere.b, 32.0 );
    wearUp = floor( wearHere.a / 16.0 ) / 15.0;
    wearFoot = mod( wearHere.a, 16.0 );
  }
  bool wearIsRoof = wearUp > ${float(FACES_SKY)}, wearIsPorous = ${isKind(SurfaceKind.Masonry, SurfaceKind.Wood)};
`;
const rust = `
  if ( wearKnown && wearSolid && wearHere.r > 0.5 ) {
    float share = wearKind == ${float(SurfaceKind.Paint)} ? 0.62 * wearAge : wearAge;
    float whole = 255.0 * ( 1.0 - share - ( wearLump.g - 0.5 ) * min( 0.2, share ) );
    float worn = ( wearHere.r - whole ) / 255.0;
    if ( worn > 0.0 ) {
      bool isUpperRim = wearFull && wearAt( wearCell + wearAbove ).r * 255.0 <= whole;
      bool isLowerRim = wearFull && wearAt( wearCell - wearAbove ).r * 255.0 <= whole;
      if ( wearKind == ${float(SurfaceKind.Masonry)} ) {
        bool isGreen = wearFoot > 0.5 && wearFoot < 2.0 + 8.0 * wearLump.g;
        diffuseColor.rgb *= worn < 0.06 ? vec3( 0.82, 0.77, 0.7 ) : vec3( 0.66, 0.59, 0.5 );
        if ( isGreen ) diffuseColor.rgb = wearTone( ${float(Tone.Moss)}, wearLight * 0.75 + 0.12 * wearLump.r );
        else if ( worn > 0.25 && wearRun > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, wearTone( ${float(Tone.Rust)}, wearLight * 0.8 ), 0.6 );
      }
      else if ( wearKind == ${float(SurfaceKind.Wood)} ) {
        diffuseColor.rgb = wearTone( ${float(Tone.OldWood)}, wearLight * ( isUpperRim ? 0.75 : 1.0 ) );
      }
      else if ( wearKind == ${float(SurfaceKind.Copper)} ) {
        diffuseColor.rgb = wearTone( ${float(Tone.Verdigris)}, wearLight * ( isUpperRim ? 0.7 : 1.05 ) );
      }
      else {
        diffuseColor.rgb = wearTone( ${float(Tone.Rust)}, 0.05 + wearLight * 0.56 + 0.24 * ( wearLump.r - 0.35 ) + wearDetail * ( isUpperRim ? -0.2 : isLowerRim ? 0.1 : 0.0 ) );
      }
    }
    else if ( wearFull && worn > -0.06 * min( 1.0, share * 5.0 ) && wearKind < 2.5 ) {
      diffuseColor.rgb *= vec3( 0.84, 0.74, 0.62 );
    }
  }
  if ( wearMoving ) {
    // Joints and edges are the darker places.
    diffuseColor.rgb = wearLight < 0.6 * wearAge ? wearTone( ${float(Tone.Rust)}, 0.08 + 0.6 * wearLight ) : diffuseColor.rgb * mix( vec3( 1.0 ), vec3( 0.8, 0.7, 0.58 ), wearAge );
    diffuseColor.rgb *= 1.0 - 0.5 * vWear.z;
  }
`;
const damage = `
  if ( wearKnown && wearSolid && wearFull && wearRun > 0.5 && wearFoot > 1.5 && wearFoot < 10.0 && ( ${isKind(SurfaceKind.Paint, SurfaceKind.Metal)} ) ) {
    // Vehicles touch each other and the gates at this height. At most one bright line in every field of 9 by 4 pixels.
    vec4 chance = wearGrainAt( floor( wearPixel / vec2( 9.0, 4.0 ) ) + 31.0 );
    vec2 way = mod( wearPixel, vec2( 9.0, 4.0 ) ) - floor( fract( chance.ar * vec2( 13.0, 7.0 ) ) * vec2( 5.0, 4.0 ) );
    if ( chance.a < 0.7 * wearAge && abs( way.y ) < 0.5 && way.x > -0.5 && way.x < 1.5 + 3.0 * chance.r ) {
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.64, 0.68 ) * ( 0.3 + wearLight ) * wearGlare, 0.7 );
    }
  }
  if ( wearKnown && wearSolid && vWear.z > 0.0 ) {
    if ( wearFull && wearKind > 0.5 ) {
      // At most one bullet hole in every field of 11 by 11 pixels.
      vec4 chance = wearGrainAt( floor( wearPixel / 11.0 ) + 7.0 );
      vec2 way = mod( wearPixel, 11.0 ) - 1.0 - floor( 8.0 * fract( chance.ar * vec2( 31.0, 7.0 ) ) );
      if ( chance.a < 0.6 * wearDetail * vWear.z && abs( way.x ) + abs( way.y ) < 1.5 ) {
        diffuseColor.rgb *= way.x + way.y < 0.5 ? 0.14 : 1.0 + 0.7 * wearDetail;
      }
    }
    if ( 0.7 * wearLump.g + 0.3 * wearLump.r < 0.44 * vWear.z ) {
      diffuseColor.rgb = wearTone( ${float(Tone.Soot)}, wearLight * 0.9 );
    }
  }
`;
const dust = `
  if ( wearKnown && wearSolid && wearFull && wearKind > 0.5 && wearSky.z > 0.0 ) {
    float held = wearIsRoof ? wearHere.g / 255.0 : max( 0.0, 0.6 - 0.05 * wearFoot );
    float depth = wearSky.z * ( 0.35 + 0.75 * held ) - 0.6 * wearLump.g - 0.2 * wearLump.r;
    if ( depth > 0.0 ) {
      // Without the way over grey it would be violet on blue.
      float share = depth > 0.12 ? 0.58 : 0.34;
      diffuseColor.rgb = mix( mix( diffuseColor.rgb, vec3( wearLight * wearLight ), 0.7 * share ), wearTone( ${float(Tone.Dust)}, 0.12 + 0.8 * wearLight ), share );
    }
  }
`;
const water = `
  if ( wearMoving && wearSky.x > 0.4 ) {
    diffuseColor.rgb *= vec3( 0.78, 0.8, 0.84 );
  }
  if ( wearKnown && wearSolid && wearKind > 0.5 && wearSky.x + wearFlow.y > 0.0 ) {
    // The rain reaches the roofs first and the walls from above. The roofs dry first as well, the feet of the walls last.
    float drying = 0.4 * wearUp + 0.3 * wearLump.g + 0.012 * wearFoot;
    float soaking = ( 1.0 - wearUp ) * ( 0.1 + 0.014 * wearRun ) + 0.25 * wearLump.g;
    float wet = wearSky.x - mix( drying, soaking, wearFlow.w ), column = wearLump.b;
    if ( wet > 0.0 ) {
      vec3 damp = wearIsPorous ? vec3( 0.58, 0.6, 0.65 ) : vec3( 0.76, 0.78, 0.83 );
      diffuseColor.rgb *= wearFull && wet < 0.07 ? sqrt( damp ) : damp;
      if ( wearFull ) {
        float shine = 0.0;
        if ( wearIsRoof ) {
          float film = 0.6 * wearLump.g + 0.4 * wearLump.r - ( wearIsPorous ? 0.05 : 0.0 );
          shine = film > 0.64 ? 0.34 : film > 0.54 ? 0.16 : 0.0;
          if ( fract( wearLump.a + floor( wearSky.w * 10.0 ) * 0.618 ) < 0.014 * wearSky.y ) shine = 0.75;
        }
        else if ( wearRun > 0.5 ) {
          if ( column < 0.17 * wearDetail * wearFlow.x ) {
            float speed = 9.0 + 12.0 * fract( column * 37.0 ), interval = 13.0 + floor( 14.0 * fract( column * 71.0 ) );
            float trail = mod( floor( wearSky.w * speed ) + float( wearAbove.y ) * wearPixel.y, interval );
            shine = trail < 0.5 ? 0.5 : trail < 2.5 ? 0.25 : trail < 5.5 ? 0.12 : 0.0;
          }
          float ahead = wearFallen( column, 1.0 + 2.0 * fract( column * 13.0 ) ) - wearRun;
          if ( fract( column * 29.0 ) < 0.22 * wearFlow.x && wearRun < ${float(LONGEST_RUN - 0.5)} && ahead > -0.5 && ahead < 1.5 ) shine = 0.8;
        }
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.52, 0.62 ) * wearGlare, shine );
      }
    }
    else if ( wearFull && wearStands && wearFlow.y > 0.0 ) {
      // Water leaves its dirt where it dries last.
      bool isMark = wet > -0.03 || ( wearIsRoof ? fract( drying * 7.0 ) < 0.16 : column < 0.22 && wearRun < 4.0 + 24.0 * fract( column * 37.0 ) );
      if ( isMark && wearLump.r < 0.3 + wearFlow.y ) {
        diffuseColor.rgb = mix( diffuseColor.rgb, wearTone( ${float(Tone.Dust)}, 0.36 + 0.72 * wearLight ), 0.4 );
      }
    }
  }
`;
const snow = `
  float wearSnow = min( wearClock.y, wearClock.z - vWear.y ) * ( 1.0 - fract( vWear.w ) ) * wearHold;
  if ( wearKnown && wearSnow > 0.01 ) {
    float bare = 1.02 - wearSnow;
    // An empty place that faces the sky belongs to the next piece of a bridge.
    if ( wearHere.g > max( 0.5, bare * 255.0 ) && ( wearSolid || ! wearIsRoof ) ) {
      bool isTop = wearFull && wearAt( wearCell + wearAbove ).g <= bare, isBottom = wearFull && wearAt( wearCell - wearAbove ).g <= bare;
      // Walls and roofs keep their shades below the snow, and a blue line around it parts it from the white ground.
      float light = ( wearSolid ? 0.16 + 0.58 * wearLight + 0.14 * wearUp + ( isTop ? 0.24 : 0.0 ) : isTop ? 0.3 : 0.74 ) + 0.14 * wearLump.g + 0.08 * wearLump.r - ( isBottom ? 0.42 : 0.0 );
      diffuseColor.rgb = wearTone( ${float(Tone.Snow)}, light * wearGlare );
      if ( ! wearSolid ) diffuseColor.a = opacity;
    }
    else if ( wearFull && wearSolid && wearRun > 0.5 && wearRun < ${float(LONGEST_RUN - 0.5)} && wearAt( wearCell + wearAbove * int( wearRun ) ).g > bare ) {
      float icicle = 2.0 + 7.0 * wearFlow.z * fract( wearLump.b * 23.0 );
      if ( wearLump.b < 0.4 * wearFlow.z && wearRun < icicle ) {
        diffuseColor.rgb = wearTone( ${float(Tone.Snow)}, ( 0.75 - 0.5 * wearRun / icicle ) * wearGlare );
      }
      // Now and then a lump slides off, five columns wide.
      vec4 chance = wearGrainAt( vec2( floor( wearPixel.x / 5.0 ), 3.0 ) );
      float ahead = wearFallen( chance.a, 14.0 + 30.0 * chance.r ) - wearRun, side = abs( mod( wearPixel.x, 5.0 ) - 2.0 );
      if ( wearStands && chance.g < wearSnow && ahead > -0.5 && ( side + abs( ahead - 2.0 ) < 2.5 || ( ahead < 16.0 && wearLump.a > 0.84 ) ) ) {
        diffuseColor.rgb = wearTone( ${float(Tone.Snow)}, ( ahead < 1.5 ? 0.5 : 0.85 ) * wearGlare );
      }
    }
  }
`;
const whenWeathered = (...parts: string[]) => `
#ifdef WEATHERED
${parts.join("")}
#endif
`;
/** Value of the define `WEATHERED`. Every level has its own program: old devices do not pay for what they do not show. */
export function getWeatheredDefine(): WeatheringLevel | false {
    return weathering.clock.value.w || false;
}
/** What time and weather do to a pixel, after `wearPlaceShader`. `aged` changes the surface itself, `cover` is what lies on it. */
export const weatheringShader = {
    parsFrag: whenWeathered(tools, frostShader.parsBuilt),
    aged: whenWeathered(reading, rust, damage),
    cover: whenWeathered(dust, water, frostShader.built, snow),
};
