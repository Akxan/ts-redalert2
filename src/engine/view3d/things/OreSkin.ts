import { ScenerySkin } from './ScenerySkin';
/** Ore is drawn as one field without cells, so no model stands for a single cell of it: only its classic picture has to go. */
export class OreSkin extends ScenerySkin {
    private isHidden = false;
    override update(): void {
        if (!this.isHidden) {
            this.isHidden = true;
            this.showPicture(false);
        }
    }
    override takeOff(): void {
        this.showPicture(true);
        this.dispose();
    }
    protected findName(): undefined {
        return undefined;
    }
    protected dress(): void { }
}
