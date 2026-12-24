import type { QualityProfile } from '@/performance/quality/VisualQuality';
import { PaletteTexture } from './material/PaletteTexture';
import { FigureField } from './model/FigureField';
import type { ModelLibrary } from './model/ModelLibrary';
import { ViewPipeline, type PipelineView } from './pipeline/ViewPipeline';
import { Rotors } from './things/Rotors';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
const TIME_WRAP = 2048;
/** The battlefield in 3D: the pipeline and everything that stands on the ground. */
export class View3D {
    readonly pipeline: ViewPipeline;
    readonly palette = new PaletteTexture();
    readonly figures: FigureField;
    /** Blades that turn too fast for a model. */
    readonly rotors: Rotors;
    constructor(private readonly view: PipelineView, readonly library: ModelLibrary) {
        this.pipeline = new ViewPipeline(view, library.fresh);
        this.figures = new FigureField(library, this.palette, this.pipeline.uniforms);
        this.pipeline.solids.add(this.figures.group);
        this.rotors = new Rotors(this.pipeline.lightState, this.pipeline.surfaceUniforms);
        this.pipeline.water.add(this.rotors.group);
    }
    /** @param shadowSize Edge of the shadow map that the player allows */
    setQuality(profile: QualityProfile, shadowSize: number): void {
        this.pipeline.setQuality(profile, shadowSize);
        this.figures.simple = profile.tier <= EffectsQuality.Low;
    }
    /** Once per frame, after the camera and before anything is looked after: what does it see now? */
    follow(): void {
        this.pipeline.follow();
        this.figures.look(this.pipeline.area);
    }
    /**
     * Once per frame, after `follow()` and after the things on the map have moved.
     * @param seconds Time of the match, stands still while it is paused
     */
    update(seconds: number): void {
        this.pipeline.uniforms.uTime.value = seconds % TIME_WRAP;
        this.figures.update(this.pipeline.area, this.view.camera.zoom);
        this.rotors.finish(seconds);
    }
    handleContextRestored(): void {
        this.library.renew();
        this.pipeline.handleContextRestored();
        this.figures.handleContextRestored();
    }
    dispose(): void {
        this.figures.dispose();
        this.rotors.dispose();
        this.pipeline.dispose();
        this.palette.dispose();
    }
}
