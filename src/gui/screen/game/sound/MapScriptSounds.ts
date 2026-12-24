import { ChannelType } from '@/engine/sound/ChannelType';
import { Coords } from '@/game/Coords';
import { EventType } from '@/game/event/EventType';
/** Sounds that the script of a map asks for. Birds, waves, traffic and wind of the original maps come this way. */
export class MapScriptSounds {
    private handlesByTile = new Map<any, Map<string, any>>();
    constructor(private worldSound: any, private sound: any, private eva: any, private player: any) { }
    handle({ type, soundId, tile }: any): void {
        switch (type) {
            case EventType.TriggerEva:
                this.eva.play(soundId);
                break;
            case EventType.TriggerSoundFx:
                if (tile) {
                    this.playAt(soundId, tile);
                }
                else {
                    this.sound.play(soundId, ChannelType.Effect);
                }
                break;
            case EventType.TriggerStopSoundFx:
                this.handlesByTile.get(tile)?.forEach((handle) => handle?.stop());
                this.handlesByTile.delete(tile);
                break;
            default:
                break;
        }
    }
    private playAt(soundId: string, tile: any): void {
        const handles = this.handlesByTile.get(tile) ?? new Map<string, any>();
        const last = handles.get(soundId);
        // A trigger may fire again and again.
        if (!last?.isLoop || !last.isPlaying()) {
            handles.set(soundId, this.worldSound.playEffect(soundId, Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z), this.player));
            this.handlesByTile.set(tile, handles);
        }
    }
}
