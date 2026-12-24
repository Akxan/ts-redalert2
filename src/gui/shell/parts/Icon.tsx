import React from 'react';
import { ICONS, iconPath, type IconName } from './icons';
export interface IconProps {
    name: IconName;
    /** Map pixels per pixel of the picture. */
    size?: number;
    className?: string;
}
const pictures = new Map<IconName, ReturnType<typeof iconPath>>();
/** Takes the colour of the words beside it. */
export const Icon: React.FC<IconProps> = React.memo(({ name, size = 1, className }) => {
    let picture = pictures.get(name);
    if (!picture) {
        pictures.set(name, picture = iconPath(ICONS[name]));
    }
    const { width, height, path } = picture;
    return (<svg className={`th-icon ${className ?? ''}`} viewBox={`0 0 ${width} ${height}`} style={{ width: `calc(var(--px) * ${width * size})`, height: `calc(var(--px) * ${height * size})` }} shapeRendering="crispEdges" aria-hidden="true">
      <path d={path}/>
    </svg>);
});
