// Kit for structures to the scale of life, 1 metre = 8 units. How to use it: BUILDINGS.md. The parts with the old sizes are in kit.mjs (K, S).
//   import { H, M, MAT } from '../lib/house.mjs';
import * as base from './house/base.mjs';
import * as leaves from './leaves.mjs';
import * as country from './house/country.mjs';
import * as inside from './house/inside.mjs';
import * as plant from './house/plant.mjs';
import * as roofs from './house/roofs.mjs';
import * as ruin from './house/ruin.mjs';
import * as services from './house/services.mjs';
import * as small from './house/small.mjs';
import * as steel from './house/steel.mjs';
import * as walls from './house/walls.mjs';
import * as yard from './house/yard.mjs';

export const H = { ...base, ...small, ...inside, ...walls, ...roofs, ...steel, ...services, ...plant, ...yard, ...country, ...ruin, ...leaves };
export const { M, MAT, SIZE, TAU, TEAM, TEAMCLOTH, TEAMDARK, bar, brick, canvas, cast, ceramic, cloth, cm, concrete, dice, earth, felt, gravel, hash, lamp, louvre, mesh, metre, on, onWall, once, planks, plaster, plate, post, rubber, sheet, slats, stand, stone, structure, tile, tube, wood } = H;
