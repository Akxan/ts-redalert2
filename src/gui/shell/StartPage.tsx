import React from 'react';
import { Icon, Lamp, PixelTitle } from './parts';
export interface StartPageProps {
    name: string;
    /** What one has to do. */
    call: string;
    onStart(): void;
    /** Whether the first click also fills the screen. Not there if the browser cannot do it. */
    fullScreen?: { label: string; hint: string; isOn: boolean; onChange(isOn: boolean): void };
}
/** Name of the game over the world at night. A click anywhere starts it. */
export const StartPage: React.FC<StartPageProps> = ({ name, call, onStart, fullScreen }) => (<>
    <button type="button" className="shell-start" data-autofocus onClick={onStart}>
      <PixelTitle text={name} size={6.4} className="shell-start-name" level={1}/>
      <span className="shell-start-call"><Icon name="next" size={3}/><span>{call}</span></span>
    </button>
    {fullScreen && <div className="shell-start-wish"><Lamp label={fullScreen.label} hint={fullScreen.hint} on={fullScreen.isOn} onChange={fullScreen.onChange}/></div>}
  </>);
