import React from 'react';
import { PixelTitle, ProgressRuler } from '../parts';
export interface ImportProgressProps {
    name: string;
    /** What is being done. */
    text: string;
    percent?: number;
    /** The first picture that was found among the files. */
    picture?: string;
}
/** While the files are fetched, unpacked and kept. */
export const ImportProgress: React.FC<ImportProgressProps> = ({ name, text, percent, picture }) => (<>
    {picture && <img className="import-picture" src={picture} alt=""/>}
    <div className="import import-progress">
      <PixelTitle text={name} size={4.7} level={1}/>
      <p role="status">{text}</p>
      <ProgressRuler label={text} share={percent === undefined ? undefined : percent / 100} text={percent === undefined ? '' : `${percent}%`}/>
    </div>
  </>);
