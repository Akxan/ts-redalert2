import { useEffect, useRef, useState } from 'react';
import { Application, SplashScreenUpdateCallback } from './Application';
import SplashScreenComponent from './gui/component/SplashScreen';
import { StartErrorBox } from './gui/component/StartErrorBox';
import type { ComponentProps } from 'react';
function App() {
    const appRef = useRef<Application | null>(null);
    const appInitialized = useRef<boolean>(false);
    const [splashScreenProps, setSplashScreenProps] = useState<ComponentProps<typeof SplashScreenComponent> | null>(null);
    const [showTestMode, setShowTestMode] = useState(false);
    const [startError, setStartError] = useState<unknown>();
    useEffect(() => {
        if (appInitialized.current) {
            return;
        }
        appInitialized.current = true;
        const handleSplashScreenUpdate: SplashScreenUpdateCallback = (props) => {
            if (props === null) {
                setSplashScreenProps(null);
            }
            else {
                setSplashScreenProps(prevProps => ({
                    ...prevProps,
                    ...props
                }));
            }
        };
        const startApp = async () => {
            if (document.getElementById('ra2web-root')) {
                try {
                    const app = appRef.current ??= new Application(handleSplashScreenUpdate);
                    await app.main();
                }
                catch (error) {
                    console.error("Error running Application.main():", error);
                    setSplashScreenProps(null);
                    setStartError(error ?? new Error('unknown'));
                }
            }
            else {
                console.warn('App.tsx: #ra2web-root not found yet, retrying...');
                setTimeout(startApp, 100);
            }
        };
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('test') === 'glsl') {
            setShowTestMode(true);
            return;
        }
        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            startApp();
        }
        else {
            document.addEventListener('DOMContentLoaded', startApp);
        }
        return () => {
            setSplashScreenProps(null);
        };
    }, []);
    if (showTestMode) {
        return (<div className="App">
        <div className="tool-bar">
          <button className="tool-home" onClick={() => {
                window.location.href = window.location.pathname;
            }}>
            返回正常模式
          </button>
        </div>
      </div>);
    }
    return (<div className="App">
      {splashScreenProps && splashScreenProps.parentElement && (<SplashScreenComponent {...splashScreenProps}/>)}
      {startError !== undefined && <StartErrorBox error={startError}/>}
    </div>);
}
export default App;
