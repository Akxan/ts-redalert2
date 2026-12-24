import React from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from './Dialog';
interface StartErrorBoxProps {
    parentElement: HTMLElement;
}
/** For a start that fails before there is a menu. The locale files may be missing by then, so the text is written out here. */
export const StartErrorBox: React.FC<StartErrorBoxProps> = ({ parentElement }) => createPortal(<Dialog kind="error" className="basic-error-box" title="启动失败 / Start failed" viewport={{ x: 0, y: 0, width: parentElement.clientWidth, height: parentElement.clientHeight }} buttons={[{ label: '重新加载 / Reload', onClick: () => window.location.reload() }]}>
      <p>游戏没有启动成功。请检查网络连接，然后重新加载页面。</p>
      <p lang="en">The game could not start. Check the connection, then reload the page.</p>
    </Dialog>, parentElement);
