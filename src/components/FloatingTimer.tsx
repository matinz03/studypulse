import { useId, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Pause, Play, Square, Timer, X } from 'lucide-react';
import './floatingTimer.css';

interface Props {
  clock: string;
  mode: string;
  subject: string;
  subcategory?: string;
  running: boolean;
  started: boolean;
  canFinish: boolean;
  canExtend: boolean;
  onToggle: () => void;
  onAdd: () => void;
  onFinish: () => void;
  onFocus: () => void;
  onClose: () => void;
}

export function FloatingTimer({ clock, mode, subject, subcategory, running, started, canFinish, canExtend, onToggle, onAdd, onFinish, onFocus, onClose }: Props) {
  const [expanded, setExpanded] = useState(false);
  const title = useId();
  const panel = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const status = running ? 'Running' : started ? 'Paused' : 'Ready';
  const action = running ? 'Pause' : started ? 'Resume' : 'Start';

  return (
    <aside className="float-timer" data-expanded={expanded} aria-label="Floating Focus timer" onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        event.stopPropagation();
        setExpanded(false);
        opener.current?.focus();
      } else if (event.key === ' ' && event.target === event.currentTarget) {
        event.preventDefault();
        onToggle();
      }
    }} tabIndex={-1}>
      <div className="float-timer-pill" onDoubleClick={onFocus} title={`${subject} · ${status} (double-click to open Focus)`}>
        <button ref={opener} type="button" className="float-timer-disclosure" aria-expanded={expanded} aria-controls={panel}
          aria-label={expanded ? 'Collapse timer controls' : 'Expand timer controls'} onClick={() => setExpanded(value => !value)}>
          <span className="float-timer-icon"><Timer size={17} aria-hidden="true" /></span>
          <span className="float-timer-clock" role="timer">{clock}</span>
          <span className="float-timer-mode">{mode}</span>
          {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
        </button>
        <button type="button" className="float-timer-play" aria-label={action + ' timer'} onClick={onToggle}>
          {running ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
        </button>
      </div>
      <div id={panel} className="float-timer-panel" aria-labelledby={title} hidden={!expanded}>
        <div className="float-timer-heading">
          <div><h2 id={title}>{subject}</h2><p>{subcategory ? subcategory + ' · ' : ''}{status}</p></div>
          <button type="button" aria-label="Dismiss floating timer" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="float-timer-actions">
          <button type="button" onClick={onFocus}>Open Focus <ArrowUpRight size={14} aria-hidden="true" /></button>
          {canExtend && <button type="button" onClick={onAdd} aria-label="Add 5 minutes">+5m</button>}
          <button type="button" onClick={onFinish} disabled={!canFinish}><Square size={13} aria-hidden="true" /> Finish</button>
        </div>
      </div>
    </aside>
  );
}
