import React from 'react';
interface PreviewFrameProps {
    /** Changes whenever a new map appears. */
    scan: number;
}
/** Viewfinder corners around the map preview. Every new map is revealed by a scan line. */
export const PreviewFrame: React.FC<PreviewFrameProps> = ({ scan }) => {
    return (<div className="preview-frame">
      {scan > 0 && (<React.Fragment key={scan}>
          <i className="preview-frame-cover"/>
          <i className="preview-frame-line"/>
        </React.Fragment>)}
      <i className="preview-frame-corners"/>
    </div>);
};
