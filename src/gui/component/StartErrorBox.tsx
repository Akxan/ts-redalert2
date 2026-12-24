import React from 'react';
import { createPortal } from 'react-dom';
import { getEarlyText } from '../../language/earlyTexts';
import { Dialog } from './Dialog';
interface StartErrorBoxProps {
    parentElement: HTMLElement;
}
/** For a start that fails before there is a menu. The tables of texts may be missing by then. */
export const StartErrorBox: React.FC<StartErrorBoxProps> = ({ parentElement }) => createPortal(<Dialog kind="error" className="basic-error-box" title={getEarlyText('TS:StartFailedTitle')} viewport={{ x: 0, y: 0, width: parentElement.clientWidth, height: parentElement.clientHeight }} buttons={[{ label: getEarlyText('TS:ReloadPage'), onClick: () => window.location.reload() }]}>
      <p>{getEarlyText('TS:StartFailed')}</p>
    </Dialog>, parentElement);
