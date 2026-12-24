import { getVisualQuality } from '@/performance/quality/QualityManager';
import { MatchModels } from './MatchModels';
import { getModelLibrary } from './model/ModelLibrary';
/** Small things that turn up in every match, loaded as a whole. */
const ALWAYS = ['shots', 'pieces'];
/**
 * Loads what a match shows from the beginning, while the loading screen is there. What is missing later keeps its picture
 * until it arrives.
 * @returns What else the match will need
 */
export async function prepareModels(game: any, onProgress?: (share: number) => void): Promise<MatchModels> {
    const library = getModelLibrary();
    library.setQuality(getVisualQuality().profile.value);
    await library.open();
    const plan = new MatchModels(game, library);
    await library.need(plan.listStart(), onProgress, ALWAYS);
    return plan;
}
