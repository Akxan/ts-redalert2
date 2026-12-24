import React from 'react';
import { Image } from './Image';
import { getPingQuality, PingQuality } from './pingQuality';
interface PingIndicatorProps {
    ping?: number;
    strings: {
        get: (key: string, ...args: any[]) => string;
    };
}
const pingImageMap = new Map<PingQuality, string>()
    .set(PingQuality.Bad, "pingr")
    .set(PingQuality.Average, "pingy")
    .set(PingQuality.Good, "pingg");
export const PingIndicator: React.FC<PingIndicatorProps> = ({ ping, strings }) => {
    const tooltip = ping !== undefined ? strings.get("Msg:PingInfo", ping) : undefined;
    return (<div className="ping-indicator" data-r-tooltip={tooltip} title={tooltip}>
      {ping !== undefined && (<Image src={pingImageMap.get(getPingQuality(ping)) + ".pcx"}/>)}
    </div>);
};
