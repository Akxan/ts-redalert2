import React from 'react';
import { LanguageChoice } from './LanguageChoice';
import { Icon, Lamp, PixelTitle } from './parts';
import type { Locale } from '@/language/languages';
import './home.css';
export interface StartPageProps {
    name: string;
    /** What one has to do. */
    call: string;
    onStart(): void;
    /** Whether the first click also fills the screen. Not there if the browser cannot do it. */
    fullScreen?: { label: string; hint: string; isOn: boolean; onChange(isOn: boolean): void };
    language: { value: string; hint: string; onChange(locale: Locale): void };
}
/** Name of the game over the world at night. A click anywhere starts it. */
export const StartPage: React.FC<StartPageProps> = ({ name, call, onStart, fullScreen, language }) => (<>
    <button type="button" className="shell-start" data-autofocus onClick={onStart}>
      <PixelTitle text={name} size={6.4} className="shell-start-name" level={1}/>
      <span className="shell-start-call"><Icon name="next" size={1.5}/><span>{call}</span></span>
    </button>
    <div className="shell-start-wish home-wishes">
      {fullScreen && <Lamp label={fullScreen.label} hint={fullScreen.hint} on={fullScreen.isOn} onChange={fullScreen.onChange}/>}
      <LanguageChoice {...language}/>
    </div>
  </>);
