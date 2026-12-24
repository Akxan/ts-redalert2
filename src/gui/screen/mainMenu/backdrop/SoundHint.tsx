import React, { useEffect, useState } from "react";
import type { BoxedVar } from "@/util/BoxedVar";
interface SoundHintProps {
    isAwake: BoxedVar<boolean>;
    text: string;
}
/** Tells that the first click brings the sound. It takes that click like the rest of the picture and leaves by itself. */
export const SoundHint: React.FC<SoundHintProps> = ({ isAwake, text }) => {
    const [awake, setAwake] = useState(isAwake.value);
    useEffect(() => {
        const { onChange } = isAwake;
        setAwake(isAwake.value);
        onChange.subscribe(setAwake);
        return () => onChange.unsubscribe(setAwake);
    }, [isAwake]);
    return <div className={"menu-sound-hint" + (awake ? " done" : "")} aria-hidden={awake}>{text}</div>;
};
