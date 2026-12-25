import { IniFile } from './data/IniFile';
import { IniSection } from './data/IniSection';
interface ViewportConfig {
    width: number;
    height: number;
}
export class Config {
    private generalData!: IniSection;
    public viewport!: ViewportConfig;
    public corsProxies: [
        string,
        string
    ][] = [];
    constructor() {
        this.corsProxies = [];
    }
    public load(iniFile: IniFile): void {
        const generalSection = iniFile.getSection("General");
        if (!generalSection) {
            throw new Error("Missing [General] section in application config");
        }
        this.generalData = generalSection;
        this.viewport = {
            width: generalSection.getNumber("viewport.width"),
            height: generalSection.getNumber("viewport.height"),
        };
        const corsProxySection = iniFile.getSection("CorsProxy");
        if (corsProxySection) {
            this.corsProxies = [];
            corsProxySection.entries.forEach((value, key) => {
                if (typeof value === 'string') {
                    this.corsProxies.push([key, value]);
                }
                else if (Array.isArray(value)) {
                    console.warn(`[Config] CorsProxy key '${key}' has an array value, using first entry: ${value[0]}`);
                    this.corsProxies.push([key, value[0]]);
                }
            });
        }
    }
    public getGeneralData(): IniSection {
        if (!this.generalData) {
            console.warn("[Config] getGeneralData called before config was properly loaded. Returning empty section.");
            return new IniSection("General");
        }
        return this.generalData;
    }
    get gameresBaseUrl(): string | undefined {
        const url = this.generalData.getString("gameresBaseUrl");
        return url === "" ? undefined : url;
    }
    get gameResArchiveUrl(): string | undefined {
        const url = this.generalData.getString("gameResArchiveUrl");
        return url === "" ? undefined : url;
    }
    get mapsBaseUrl(): string | undefined {
        const url = this.generalData.getString("mapsBaseUrl");
        return url === "" ? undefined : url;
    }
    get modsBaseUrl(): string | undefined {
        const url = this.generalData.getString("modsBaseUrl");
        return url === "" ? undefined : url;
    }
    /** Server for online play, when it is not the one this page came from. */
    get onlineServerUrl(): string | undefined {
        return this.generalData.getString("onlineServerUrl") || undefined;
    }
    get devMode(): boolean {
        return this.generalData.getBool("dev");
    }
    get patchNotesUrl(): string | undefined {
        const url = this.generalData.getString("patchNotesUrl");
        return url.length > 0 ? url : undefined;
    }
    get modSdkUrl(): string | undefined {
        const url = this.generalData.getString("modSdkUrl");
        return url.length > 0 ? url : undefined;
    }
    public getCorsProxy(urlToMatch: string): string | undefined {
        let wildcardProxy: string | undefined = undefined;
        for (const [pattern, proxyUrl] of this.corsProxies) {
            if (pattern.startsWith(".")) {
                if (urlToMatch.endsWith(pattern)) {
                    return proxyUrl;
                }
            }
            else if (pattern === "*") {
                wildcardProxy = proxyUrl;
            }
            else {
                if (urlToMatch === pattern) {
                    return proxyUrl;
                }
            }
        }
        return wildcardProxy;
    }
}
