import { useCallback, useSyncExternalStore } from 'react';
import type { BoxedVar } from '@/util/BoxedVar';
/** The value of an option, drawn anew when somebody changes it. */
export function useValue<T>(box: BoxedVar<T>): T {
    return useSyncExternalStore(useCallback((listener) => {
        box.onChange.subscribe(listener);
        return () => box.onChange.unsubscribe(listener);
    }, [box]), () => box.value);
}
