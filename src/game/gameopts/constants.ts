import { AiDifficulty } from "./GameOpts";
export const RANDOM_COUNTRY_ID = -2;
export const RANDOM_COLOR_ID = -2;
export const RANDOM_START_POS = -2;
export const NO_TEAM_ID = -2;
export const OBS_TEAM_ID = -3;
export const OBS_COUNTRY_ID = -3;
export const OBS_COLOR_ID = -2;
export const RANDOM_COUNTRY_NAME = "Random";
export const OBS_COUNTRY_NAME = "Observer";
/** Computer players that a new match offers, the one that only stands there at the end. `Normal` is here no more: it only plays on in old recordings. */
export const AI_CHOICES: readonly AiDifficulty[] = [AiDifficulty.Beginner, AiDifficulty.Regular, AiDifficulty.Hard, AiDifficulty.Easy];
/** The one that waits for somebody who plays for the first time. */
export const DEFAULT_AI = AiDifficulty.Regular;
export const aiUiNames = new Map<AiDifficulty, string>()
    .set(AiDifficulty.Beginner, "GUI:AIBeginner")
    .set(AiDifficulty.Regular, "GUI:AIMedium")
    .set(AiDifficulty.Hard, "GUI:AIHard")
    .set(AiDifficulty.Easy, "GUI:AIDummy")
    .set(AiDifficulty.Normal, "GUI:AINormal")
    .set(AiDifficulty.Custom, "GUI:AICustom");
export const aiUiTooltips = new Map<AiDifficulty, string>()
    .set(AiDifficulty.Beginner, "GUI:AIBeginner:Tooltip")
    .set(AiDifficulty.Regular, "GUI:AIMedium:Tooltip")
    .set(AiDifficulty.Hard, "GUI:AIHard:Tooltip")
    .set(AiDifficulty.Easy, "GUI:AIDummy:Tooltip")
    .set(AiDifficulty.Normal, "GUI:AINormal:Tooltip")
    .set(AiDifficulty.Custom, "GUI:AICustom:Tooltip");
export const RANDOM_COUNTRY_UI_NAME = "GUI:RandomEx";
export const RANDOM_COUNTRY_UI_TOOLTIP = "STT:PlayerSideRandom";
export const OBS_COUNTRY_UI_NAME = "GUI:Observer";
export const OBS_COUNTRY_UI_TOOLTIP = "STT:PlayerSideObserver";
export const RANDOM_COLOR_NAME = "";
