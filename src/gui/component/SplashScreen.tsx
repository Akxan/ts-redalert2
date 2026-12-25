import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { ProgressRuler } from '../shell/parts/ProgressRuler';
import './splash.css';
import { parseSplashStatus } from './splashProgress';
export interface SplashScreenProps {
    width: number;
    height: number;
    parentElement: HTMLElement | null;
    backgroundImage?: string;
    loadingText?: string;
    onRender?: () => void;
}
/** Until the first page of the menus stands: the night, and at the foot the ruler with what is being fetched. A picture from the files of the game fills it. */
const SplashScreen: React.FC<SplashScreenProps> = ({ parentElement, backgroundImage, loadingText, onRender, }) => {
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
    return createPortal(<div className={classNames('splash', { pictured: backgroundImage })} style={{ backgroundImage: backgroundImage ? `url(${backgroundImage})` : undefined }}>
      {text && (<div className="splash-foot">
          <ProgressRuler label={text} share={percent === undefined ? undefined : percent / 100} text={percent === undefined ? '' : `${percent}%`}/>
          <p className="splash-text" role="status">{text}</p>
        </div>)}
    </div>, host);
};
export default SplashScreen;
