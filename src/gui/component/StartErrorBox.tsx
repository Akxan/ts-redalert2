import React from 'react';
import { getEarlyText } from '../../language/earlyTexts';
import { describeError, StopPage } from './StopPage';
/** For a start that fails before there is a menu. The tables of texts may be missing by then. */
export const StartErrorBox: React.FC<{ error?: unknown }> = ({ error }) => (<StopPage name={getEarlyText('TS:ShellName')} message={getEarlyText('TS:StartFailed')} details={error ? { title: getEarlyText('TS:ErrorDetails'), text: describeError(error) } : undefined} retry={{ label: getEarlyText('TS:TryAgain'), onClick: () => window.location.reload() }}/>);
