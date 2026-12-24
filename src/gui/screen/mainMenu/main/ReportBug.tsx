import React from 'react';
import { Strings } from '../../../../data/Strings';
export interface ReportBugProps {
    discordUrl?: string;
    strings: Strings;
}
export const ReportBug: React.FC<ReportBugProps> = ({ discordUrl, strings }) => {
    return (<div className="report-bug">
      <p>{strings.get('TS:ReportBugDesc')}</p>
      {discordUrl && (<a href={discordUrl} target="_blank" rel="noopener noreferrer" onClick={() => {
                window.gtag?.('event', 'discord_click');
            }}>
          {discordUrl}
        </a>)}
    </div>);
};
