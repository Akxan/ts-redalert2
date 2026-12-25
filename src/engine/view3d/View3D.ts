import type { QualityProfile } from '@/performance/quality/VisualQuality';
import { PaletteTexture } from './material/PaletteTexture';
import { FigureField } from './model/FigureField';
import type { ModelLibrary } from './model/ModelLibrary';
import { ViewPipeline, type PipelineView } from './pipeline/ViewPipeline';
import { Hangings } from './things/Hangings';
import { Rotors } from './things/Rotors';
import { Sites } from './things/site/Sites';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
const TIME_WRAP = 2048;
/** The battlefield in 3D: the pipeline and everything that stands on the ground. */
export class View3D {
    readonly pipeline: ViewPipeline;
    readonly palette = new PaletteTexture();
    readonly figures: FigureField;
    /** Snow and icicles at the edges of roofs. */
    readonly hangings: Hangings;
    /** Blades that turn too fast for a model. */
    readonly rotors: Rotors;
    /** Buildings that go up or come down. */
    readonly sites: Sites;
    /** For the ground, which has pictures of its own on the graphics card. */
    onContextRestored?: () => void;
    constructor(private readonly view: PipelineView, readonly library: ModelLibrary) {
        this.pipeline = new ViewPipeline(view, library);
        this.pipeline.onContextRestored = this.handleContextRestored;
        this.figures = new FigureField(this.palette, this.pipeline.uniforms);
        this.sites = new Sites(this.figures, this.palette, this.pipeline.uniforms);
        this.pipeline.solids.add(this.sites.pieces.mesh);
        this.pipeline.solids.add(this.figures.group);
        this.rotors = new Rotors(this.pipeline.lightState, this.pipeline.surfaceUniforms);
        this.pipeline.water.add(this.rotors.group);
        this.hangings = new Hangings(this.palette, this.pipeline.uniforms);
        this.pipeline.solids.add(this.hangings.group);
    }
    /** @param shadowSize Edge of the shadow map that the player allows */
    setQuality(profile: QualityProfile, shadowSize: number): void {
        this.pipeline.setQuality(profile, shadowSize);
        const isWeak = profile.tier <= EffectsQuality.Low;
        this.library.setQuality(profile);
        this.figures.setFinest(isWeak ? 'core' : profile.tier >= EffectsQuality.High ? 'fine' : 'detail');
        this.sites.quality = profile;
    }
    /** Once per frame, after the camera and before anything is looked after: what does it see now? */
    follow(): void {
        this.pipeline.follow();
    }
    /**
     * Once per frame, after `follow()` and after the things on the map have moved.
     * @param seconds Time of the match, stands still while it is paused
     */
    update(seconds: number): void {
        this.pipeline.uniforms.uTime.value = seconds % TIME_WRAP;
        this.figures.update(this.pipeline.area, this.view.camera.zoom, this.pipeline.fineness);
        this.rotors.finish(seconds);
    }
    dispose(): void {
        this.sites.dispose();
        this.figures.dispose();
        this.rotors.dispose();
        this.hangings.dispose();
        this.pipeline.dispose();
        this.palette.dispose();
        this.library.clear();
    }
    private readonly handleContextRestored = (): void => {
        this.library.renew();
        this.figures.handleContextRestored();
        this.onContextRestored?.();
    };
}
