interface Place {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
const places = new WeakMap<object, Place>();
/** Somebody is seen elsewhere than the match has him, because he still comes out of a house. @param place Left out as soon as he has caught up */
export function setWhereabouts(person: object, place?: Place): void {
    if (place) {
        places.set(person, place);
    }
    else {
        places.delete(person);
    }
}
/** Where one sees him. Undefined if that is where the match has him, as for nearly everybody. */
export function findWhereabouts(person: object): Place | undefined {
    return places.get(person);
}
