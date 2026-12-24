import { createContext } from 'react';

/**
 * In a room a choice is only a wish. Counts the wishes that were refused: the fields below go back to what
 * holds, although none of their properties has changed.
 */
export const SelectRevision = createContext(0);
