import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MapPin } from 'lucide-react';

export interface Waypoint {
  id: string;
  name: string;
  x: number;
  y: number;
}

interface Props {
  scene: string;
  title: string;
  points: Waypoint[];
  start: Waypoint;
  restored?: boolean;
  onArrive: (id: string) => void;
}

const directions: Record<string, [number, number]> = {
  w: [0,-1], arrowup: [0,-1], s: [0,1], arrowdown: [0,1],
  a: [-1,0], arrowleft: [-1,0], d: [1,0], arrowright: [1,0],
};

export function EclipseWalk({ scene, title, points, start, restored, onArrive }: Props) {
  const avatar = useRef<HTMLDivElement>(null);
  const position = useRef({ x: start.x, y: start.y });
  const held = useRef(new Set<string>());
  const destination = useRef<Waypoint | null>(null);
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const [walking, setWalking] = useState(false);

  useEffect(() => {
    let frame = 0;
    let last = 0;
    let moving = false;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const loop = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, .04) : 0;
      last = now;
      const pos = position.current;
      let dx = 0;
      let dy = 0;
      held.current.forEach(key => {
        dx += directions[key][0];
        dy += directions[key][1];
      });
      const waypoint = destination.current;
      if (waypoint) {
        dx = waypoint.x - pos.x;
        dy = (waypoint.y - pos.y) * .66;
      }
      const distance = Math.hypot(dx, dy);
      const step = dt * 30;
      const active = distance > 0;
      if (waypoint && (distance < step || reduceMotion.matches)) {
        position.current = { x: waypoint.x, y: waypoint.y };
        destination.current = null;
        arrive.current(waypoint.id);
      } else if (active) {
        pos.x = Math.min(93, Math.max(8, pos.x + dx / distance * step));
        pos.y = Math.min(91, Math.max(21, pos.y + dy / distance * step / .66));
      }
      if (document.hidden) {
        last = 0;
        frame = requestAnimationFrame(loop);
        return;
      }
      if (avatar.current && (active || waypoint)) {
        avatar.current.style.left = position.current.x + '%';
        avatar.current.style.top = position.current.y + '%';
        if (dx) avatar.current.dataset.facing = dx < 0 ? 'left' : 'right';
      }
      if (moving !== active) {
        moving = active;
        setWalking(moving);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const clear = () => held.current.clear();
    window.addEventListener('blur', clear);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('blur', clear);
    };
  }, []);

  function goTo(point: Waypoint) {
    held.current.clear();
    destination.current = point;
  }

  return <>
    <div
      className="eclipse-map"
      style={{ backgroundImage: 'url(/eclipse/' + scene + '.webp)' }}
      role="group"
      aria-label={title + ' walking map'}
      tabIndex={0}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        const key = event.key.toLowerCase();
        if (key in directions) {
          event.preventDefault();
          destination.current = null;
          held.current.add(key);
        }
        if (key === 'enter' || key === ' ') {
          const pos = position.current;
          const nearest = points.find(point => Math.hypot(point.x - pos.x, (point.y - pos.y) * .66) < 9);
          if (nearest) {
            event.preventDefault();
            arrive.current(nearest.id);
          }
        }
      }}
      onKeyUp={event => held.current.delete(event.key.toLowerCase())}
      onBlur={() => held.current.clear()}
    >
      {scene === 'citadel' && <span className={restored ? 'eclipse-beacon' : 'eclipse-dim-tower'} aria-hidden="true" />}
      <div ref={avatar} className={'eclipse-avatar' + (walking ? ' walking' : '')} style={{ left: start.x+'%', top:start.y+'%' }} aria-hidden="true">
        <img src="/eclipse/explorer.webp" alt="" draggable="false" />
      </div>
      {points.map(point => <button
        type="button" className="eclipse-marker" key={point.id}
        style={{ left: point.x + '%', top: Math.min(94, point.y + 6) + '%' }}
        onClick={() => goTo(point)}><MapPin size={14} aria-hidden="true"/><span>{point.name}</span></button>)}
    </div>
    <div className="eclipse-walk-controls">
      <span>Tap a landmark or walk to it with WASD. Press Enter to interact.</span>
      <div className="eclipse-dpad" aria-label="Walk with touch">
        {([['a','Left',ArrowLeft],['w','Up',ArrowUp],['s','Down',ArrowDown],['d','Right',ArrowRight]] as const).map(([key,label,Icon]) => <button
          key={key} type="button" aria-label={'Walk ' + label.toLowerCase()}
          onPointerDown={event => {
            destination.current = null;
            held.current.add(key);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onLostPointerCapture={() => held.current.delete(key)}
          onPointerUp={() => held.current.delete(key)}
          onPointerCancel={() => held.current.delete(key)}
          onClick={event => {
            if (event.detail !== 0) return;
            const [dx,dy] = directions[key];
            const pos = position.current;
            position.current = { x: Math.min(93, Math.max(8, pos.x + dx * 5)), y: Math.min(91, Math.max(21, pos.y + dy * 5)) };
          }}
        ><Icon size={16} aria-hidden="true"/></button>)}
      </div>
    </div>
  </>;
}
