import { GRAVITY as REAL_GRAVITY } from "@/engine/view3d/things/proportions";
import { GRAVITY } from "../../core/BodyPool";
/**
 * Pictures of bodies fall three times as fast as in life. People of real size need real gravity: they fly the same way,
 * as high and as far, only that much slower.
 */
export const PACE = Math.sqrt(REAL_GRAVITY / GRAVITY);
