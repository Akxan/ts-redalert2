// Where everything lies. HARNESS is the folder of the drawing kit that paints the ground, the maps go through a folder of their own.
import { join, resolve } from 'node:path';
export const WORK = process.env.WORK ?? resolve(import.meta.dirname, '../../..');
export const HARNESS = process.env.HARNESS ?? resolve(WORK, '../../harness');
export const TMP = process.env.OUT ?? join(WORK, '../maps-out');
