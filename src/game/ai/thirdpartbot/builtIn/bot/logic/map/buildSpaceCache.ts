import { GameApi, Size, Vector2 } from "../../../game-api";
import {
    DiagonalMapBounds,
    IncrementalGridCache,
    IncrementalGridCell,
    listSteps,
    SequentialScanStrategy,
    toHeatmapColor,
} from "./incrementalGridCache";
import { canBuildOnTile } from "../common/tileUtils";

const CELLS_PER_UPDATE = 128;
// until every cell has been looked at once
const CELLS_PER_FIRST_UPDATE = 256;

// The DT algorithm runs in 3 passes. The last pass needs to run in reverse.
const PASS_COUNT = 3;

const NEVER = -1;

// distance transform to find flat, buildable areas.
//
// Every computer player goes through some hundred cells every time it thinks, and through all of them when it looks for a place for a
// new base. That is why the cells are plain numbers, in column-major order, and the way of the scan is worked out only once.
export class BuildSpaceCache {
    private readonly width: number;
    private readonly height: number;
    /** The cells in the order of the scan. */
    private readonly order: Int32Array;
    /** How far it is from a cell to the next one that cannot be built on. */
    private readonly values: Float64Array;
    private readonly updatedAt: Int32Array;

    private passIndex = 0;
    private nextStep = 0;
    private hasFinishedAtLeastOnce = false;

    constructor(
        mapSize: Size,
        private gameApi: GameApi,
        private diagonalMapBounds: DiagonalMapBounds,
    ) {
        const { width, height } = mapSize;
        this.width = width;
        this.height = height;
        const steps = listSteps(new SequentialScanStrategy(1, diagonalMapBounds), width, height);
        this.order = Int32Array.from(steps, ({ x, y }) => (x < width && y < height ? x * height + y : NEVER));
        this.values = new Float64Array(width * height).fill(Number.MAX_VALUE);
        this.updatedAt = new Int32Array(width * height).fill(NEVER);
    }

    public update(gameTick: number) {
        const count = this.isFinished() ? CELLS_PER_UPDATE : CELLS_PER_FIRST_UPDATE;
        for (let i = 0; i < count; ++i) {
            if (this.nextStep === this.order.length) {
                this.nextStep = 0;
                if (++this.passIndex === PASS_COUNT) {
                    // start over with the next update
                    this.passIndex = 0;
                    this.hasFinishedAtLeastOnce = true;
                    break;
                }
            }
            const cell = this.getCellOfStep(this.passIndex, this.nextStep++);
            this.values[cell] = this.computeValue(cell);
            this.updatedAt[cell] = gameTick;
        }
    }

    private getCellOfStep(passIndex: number, step: number): number {
        const cell = this.order[passIndex === PASS_COUNT - 1 ? this.order.length - 1 - step : step];
        if (cell === NEVER) {
            throw new TypeError("The scan left the map");
        }
        return cell;
    }

    private computeValue(cell: number): number {
        const { width, height, values } = this;
        const value = values[cell];
        const x = Math.floor(cell / height);
        const y = cell - x * height;
        if (this.passIndex === 0) {
            // First DT pass: set unbuildable tiles as distance 0
            const tile = this.gameApi.mapApi.getTile(x, y);
            return tile && canBuildOnTile(tile, this.gameApi) ? value : 0;
        }
        if (this.passIndex === 1) {
            // Second DT pass: all cells (except edges) update from top left
            if (x === 0 || y === 0) {
                return value;
            }
            return Math.min(value, Math.min(values[cell - height] + 1, values[cell - 1] + 1));
        }
        // Last DT pass: all cells update from bottom right
        if (x === width - 1 || y === height - 1) {
            return value;
        }
        return Math.min(value, Math.min(values[cell + height] + 1, values[cell + 1] + 1));
    }

    // visible for debugging
    public get _cache(): IncrementalGridCache<number> {
        const { width, height } = this;
        const getCell = (x: number, y: number): IncrementalGridCell<number> | null => {
            if (x < 0 || x >= width || y < 0 || y >= height) {
                return null;
            }
            const updatedAt = this.updatedAt[x * height + y];
            return { value: this.values[x * height + y], lastUpdatedTick: updatedAt === NEVER ? null : updatedAt };
        };
        const strategy = new SequentialScanStrategy(1, this.diagonalMapBounds);
        return {
            getSize: () => ({ width, height }),
            getCell,
            forEach: (fn) => listSteps(strategy, width, height).forEach(({ x, y }) => fn(x, y, getCell(x, y)!)),
            forEachInRadius: (startX, startY, radius, fn) =>
                strategy
                    .getNeighbours(startX, startY, width, height, radius)
                    .forEach(({ x, y, dist }) => fn(x, y, getCell(x, y)!, dist)),
            _renderScale: () => 1,
            _getCellDebug: (x, y) => {
                const cell = getCell(x, y);
                return cell && { ...cell, color: toHeatmapColor(Math.min(15, cell.value), 0, 15) };
            },
        };
    }

    public isFinished() {
        return this.hasFinishedAtLeastOnce;
    }

    public findSpace(tiles: number): Vector2[] {
        if (!this.isFinished()) {
            return [];
        }
        type Candidate = {
            x: number;
            y: number;
            value: number;
        };
        const { height, values } = this;
        const candidates: Candidate[] = [];
        // the scan goes row by row, and only candidates of the rows around can be close enough
        let row: number | undefined;
        let candidatesAround: Candidate[] = [];
        // The whole way of the scan, with all its passes: a cell that comes again finds candidates that have moved in the meantime
        for (let passIndex = 0; passIndex < PASS_COUNT; ++passIndex) {
            for (let step = 0; step < this.order.length; ++step) {
                const cell = this.getCellOfStep(passIndex, step);
                const value = values[cell];
                // we know it has a value if the scan is 'finished'
                if (!(value >= tiles) || this.updatedAt[cell] === NEVER) {
                    continue;
                }
                const x = Math.floor(cell / height);
                const y = cell - x * height;
                if (y !== row) {
                    row = y;
                    candidatesAround = candidates.filter((c) => Math.abs(c.y - y) < tiles);
                }
                // if there's a candidate within `tiles` distance, use the higher of the two
                const otherCandidate = candidatesAround.find(
                    (c) => (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < tiles * tiles,
                );
                if (!otherCandidate) {
                    const candidate = { x, y, value };
                    candidates.push(candidate);
                    candidatesAround.push(candidate);
                } else if (otherCandidate.value < value) {
                    otherCandidate.x = x;
                    otherCandidate.y = y;
                    otherCandidate.value = value;
                }
            }
        }
        return candidates.map(({ x, y }) => new Vector2(x, y));
    }
}
