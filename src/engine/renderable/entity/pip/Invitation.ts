/** What a building or vehicle under the pointer offers to the selected units. */
export interface Invitation {
    /** False: there is a way in, but not now, for example because every place is taken. */
    isOpen: boolean;
    /** Key of the text that says what a click does, or why it does nothing. */
    text: string;
}
