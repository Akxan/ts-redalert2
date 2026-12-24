import React from "react";
interface ToastsProps {
    messages: string[];
    viewport: {
        x: number;
        y: number;
        width: number;
    };
    zIndex?: number;
}
export const Toasts: React.FC<ToastsProps> = ({ messages, viewport, zIndex }) => {
    return (<div style={{
            position: "absolute",
            top: viewport.y,
            left: viewport.x,
            width: viewport.width,
            zIndex: zIndex,
            pointerEvents: "none",
        }}>
      <div className="toasts">
        {messages.map((msg, idx) => (<div key={idx} className="toast">
            {msg}
          </div>))}
      </div>
    </div>);
};
