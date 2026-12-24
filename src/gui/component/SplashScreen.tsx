import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { parseSplashStatus } from './splashProgress';
export interface SplashScreenProps {
    width: number;
    height: number;
    parentElement: HTMLElement | null;
    backgroundImage?: string;
    loadingText?: string;
    onRender?: () => void;
}
const SplashScreen: React.FC<SplashScreenProps> = ({ width, height, parentElement, backgroundImage, loadingText, onRender, }) => {
    const [host, setHost] = useState<HTMLDivElement>();
    useEffect(() => {
        if (!parentElement) {
            return;
        }
        const element = document.createElement('div');
        element.className = 'splash-host';
        parentElement.appendChild(element);
        setHost(element);
        onRender?.();
        return () => {
            element.remove();
            setHost(undefined);
        };
    }, [parentElement]);
    if (!host) {
        return null;
    }
    const { text, percent } = parseSplashStatus(loadingText ?? '');
    return createPortal(<div className={classNames('splash', { 'splash-picture': backgroundImage })} style={{ width, height, backgroundImage: backgroundImage ? `url(${backgroundImage})` : undefined }}>
      {text && (<div className="splash-panel">
          <div className="splash-emblem"/>
          <div className="splash-text">{text}</div>
          <div className={classNames('splash-bar', { 'splash-bar-busy': percent === undefined })} style={{ '--fc-fill': (percent ?? 0) / 100 } as React.CSSProperties}>
            <div className="splash-bar-track"><div className="splash-bar-fill"/></div>
            <div className="splash-percent">{percent === undefined ? '' : `${percent}%`}</div>
          </div>
        </div>)}
    </div>, host);
};
export default SplashScreen;
