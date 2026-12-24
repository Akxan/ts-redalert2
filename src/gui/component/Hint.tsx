import React from 'react';
interface HintProps {
    text: string;
}
/** Small marker with an explanation that opens on hover, keyboard focus or tap. */
export const Hint: React.FC<HintProps> = ({ text }) => (<span className="info" tabIndex={0} role="note" aria-label={text} onClick={(e) => e.preventDefault()}>
    <span className="info-text">{text}</span>
  </span>);
