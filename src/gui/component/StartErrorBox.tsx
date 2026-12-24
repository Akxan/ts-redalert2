import React from 'react';
import { Question } from '../shell/parts';
/** For a start that fails before there is a menu. The locale files may be missing by then, so the text is written out here. */
export const StartErrorBox: React.FC = () => (<Question kind="error" title="启动失败 / Start failed" onClose={() => undefined} buttons={[{ label: '重新加载 / Reload', onClick: () => window.location.reload() }]}>
      <p>游戏没有启动成功。请检查网络连接，然后重新加载页面。</p>
      <p lang="en">The game could not start. Check the connection, then reload the page.</p>
    </Question>);
