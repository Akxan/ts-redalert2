import React from 'react';
export interface TestEntryItem {
    icon: string;
    label: string;
    tooltip: string;
    onClick: () => void;
}
interface TestEntryPanelProps {
    title: string;
    items: TestEntryItem[];
}
export const TestEntryPanel: React.FC<TestEntryPanelProps> = ({ title, items }) => (<div className="fc-plate test-entry">
      <div className="fc-titlebar">{title}</div>
      <div className="test-entry-list">
        {items.map((item) => (<button key={item.label} type="button" className="fc-tile fc-key" onClick={item.onClick}>
          <span className="fc-tile-icon" aria-hidden="true">{item.icon}</span>
          <span className="fc-tile-label">{item.label}</span>
          <span className="fc-tile-text">{item.tooltip}</span>
        </button>))}
      </div>
    </div>);
