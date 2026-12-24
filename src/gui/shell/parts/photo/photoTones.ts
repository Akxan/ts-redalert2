/** What the land of a battlefield looks like from above. */
export type Climate = 'green' | 'snow' | 'desert' | 'city';
export interface PhotoTones {
    /** From the deep to the shallow. */
    water: readonly string[];
    foam: string;
    /** From the wet to the dry. */
    sand: readonly string[];
    /** Open land, and the same on hills: from dark to light. */
    low: readonly string[];
    high: readonly string[];
    /** The dark face of a cliff. */
    cliff: readonly string[];
    tree: readonly string[];
    road: string;
}
/** The colours of the study: few and clear, so that a map can be told from the others at the size of a stamp. */
export const PHOTO_TONES: Readonly<Record<Climate, PhotoTones>> = {
    green: {
        water: ['#0b2848', '#103659', '#17476c', '#2a6a86'], foam: '#8fc4c4', sand: ['#8d7850', '#b89d66', '#d8bf86'],
        low: ['#2c401f', '#3b5426', '#4d682d', '#637d38', '#7f9648'], high: ['#4a4a30', '#5e5b3a', '#787148', '#968a5a', '#b5a572'],
        cliff: ['#2b2620', '#443a2f', '#62533f'], tree: ['#14250f', '#1f3817', '#305022', '#4a6d2f'], road: '#8b8272',
    },
    snow: {
        water: ['#0a2340', '#0f3050', '#174263', '#33637f'], foam: '#c6dfe6', sand: ['#7f8fa6', '#a4b4c6', '#c6d2de'],
        low: ['#7488a5', '#93a6bf', '#b0c0d3', '#cbd7e4', '#e6edf3'], high: ['#8494ac', '#a2b2c6', '#bfccda', '#dae3eb', '#f7fafb'],
        cliff: ['#2c3240', '#444c5e', '#646d80'], tree: ['#17262b', '#27403f', '#3f5c55', '#8ba6a3'], road: '#6d7484',
    },
    desert: {
        water: ['#0d2c48', '#134059', '#1e566a', '#3f7f86'], foam: '#a5cfc0', sand: ['#a07a48', '#c39a5e', '#dfbd82'],
        low: ['#7c5630', '#986c3b', '#b58648', '#cda05a', '#e2bd78'], high: ['#74492f', '#8f5d3a', '#ab7647', '#c79259', '#deb175'],
        cliff: ['#3a231a', '#5b3726', '#7d4f33'], tree: ['#262c14', '#3a441d', '#55622a', '#7b8439'], road: '#a08a68',
    },
    city: {
        water: ['#0c243f', '#113250', '#1a4460', '#33647a'], foam: '#94b7b8', sand: ['#6f6c62', '#8e8a7c', '#aba694'],
        low: ['#3a4433', '#4a5640', '#5c684c', '#717c5a', '#8a9269'], high: ['#494c44', '#5c5f54', '#727466', '#8b8c7b', '#a6a592'],
        cliff: ['#25272a', '#3b3e42', '#55595c'], tree: ['#18261a', '#253b22', '#37532d', '#50703c'], road: '#4b4d52',
    },
};
export const ORE_TONES = ['#e8a62c', '#ffd766', '#b87414'] as const;
export const GEM_TONES = ['#7fe0c8', '#5aa2ea', '#e678b0'] as const;
export const ROOF_TONES = ['#8f8a80', '#a59a86', '#77706c', '#98705a'] as const;
