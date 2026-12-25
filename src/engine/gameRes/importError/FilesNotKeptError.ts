/** The import goes on, but the files are gone when the page is closed. */
export class FilesNotKeptError extends Error {
    constructor() {
        super("The browser does not let this page keep files.");
        this.name = "FilesNotKeptError";
    }
}
