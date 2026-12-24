const RESTING = 1e-3;
/** How fast something swings and how soon it comes to rest. One is shared by all units of a kind. */
export class SpringKind {
    /** Speed that lets a resting spring swing out by 1. */
    readonly launch: number;
    keep = 1;
    carry = 0;
    pull = 0;
    coast = 1;
    private readonly omega: number;
    private readonly damped: number;
    /**
     * @param swings Swings per second
     * @param damping Just above 0 swings for ages, just below 1 comes back without swinging over
     */
    constructor(swings: number, private readonly damping: number) {
        const root = Math.sqrt(1 - damping * damping);
        this.omega = swings * 2 * Math.PI;
        this.damped = this.omega * root;
        this.launch = this.omega * Math.exp((damping / root) * Math.acos(damping));
    }
    /** Exact solution for one time step, so that the frame rate makes no difference. */
    prepare(dt: number): void {
        const { omega, damping, damped } = this;
        const decay = Math.exp(-damping * omega * dt);
        const cos = decay * Math.cos(damped * dt);
        const sin = (decay * Math.sin(damped * dt)) / damped;
        this.keep = cos + damping * omega * sin;
        this.carry = sin;
        this.pull = -omega * omega * sin;
        this.coast = cos - damping * omega * sin;
    }
}
/** A damped spring in three directions: the lean of a hull or the way a soldier is pushed. */
export class Swing {
    x = 0;
    y = 0;
    z = 0;
    private speedX = 0;
    private speedY = 0;
    private speedZ = 0;
    private restX = 0;
    private restY = 0;
    private restZ = 0;
    /** @param limit No row of kicks swings it out much further than this */
    constructor(private readonly kind: SpringKind, private readonly limit: number) { }
    get resting(): boolean {
        return this.x === 0 && this.y === 0 && this.z === 0 && this.speedX === 0 && this.speedY === 0 && this.speedZ === 0;
    }
    /** Kicks it so that it swings out by this much when it was at rest. */
    kick(x: number, y: number, z: number): void {
        const { launch } = this.kind;
        this.accelerate(x * launch, y * launch, z * launch);
    }
    /** Changes the speed directly, for example when the ground below stops falling away. */
    accelerate(x: number, y: number, z: number): void {
        const { limit, kind: { launch } } = this;
        const speedX = this.speedX + x;
        const speedY = this.speedY + y;
        const speedZ = this.speedZ + z;
        // The further out it is, the less speed it can take.
        const room = limit * limit - squared(this.x - this.restX, this.y - this.restY, this.z - this.restZ);
        const most = Math.max(room * launch * launch, squared(this.speedX, this.speedY, this.speedZ));
        const wanted = squared(speedX, speedY, speedZ);
        const share = wanted > most ? Math.sqrt(most / wanted) : 1;
        this.speedX = speedX * share;
        this.speedY = speedY * share;
        this.speedZ = speedZ * share;
    }
    /** Moves on by the time step its kind was prepared for, pulled towards the given place. */
    step(targetX = 0, targetY = 0, targetZ = 0): void {
        const { keep, carry, pull, coast } = this.kind;
        const x = this.x - targetX;
        const y = this.y - targetY;
        const z = this.z - targetZ;
        this.x = targetX + keep * x + carry * this.speedX;
        this.y = targetY + keep * y + carry * this.speedY;
        this.z = targetZ + keep * z + carry * this.speedZ;
        this.speedX = pull * x + coast * this.speedX;
        this.speedY = pull * y + coast * this.speedY;
        this.speedZ = pull * z + coast * this.speedZ;
        this.restX = targetX;
        this.restY = targetY;
        this.restZ = targetZ;
        if (targetX === 0 && targetY === 0 && targetZ === 0) {
            const rest = this.limit * RESTING;
            const slow = rest * this.kind.launch;
            if (Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z) < rest &&
                Math.abs(this.speedX) + Math.abs(this.speedY) + Math.abs(this.speedZ) < slow) {
                this.reset();
            }
        }
    }
    reset(): void {
        this.x = this.y = this.z = this.speedX = this.speedY = this.speedZ = 0;
        this.restX = this.restY = this.restZ = 0;
    }
}
function squared(x: number, y: number, z: number): number {
    return x * x + y * y + z * z;
}
