import { useEffect, useRef } from 'react';

const RIPPLE_LIFETIME = 700;
const MAX_RIPPLES = 12;

export default function InteractiveBackground() {
  const layerRef = useRef(null);

  useEffect(() => {
    const layer = layerRef.current;
    const timers = new Set();
    const handleClick = (event) => {
      if (event.detail === 0 || !layer) return;

      const ripple = document.createElement('span');
      ripple.className = 'water-drop-effect';
      ripple.style.left = `${event.clientX}px`;
      ripple.style.top = `${event.clientY}px`;

      for (const className of ['water-drop-ripple', 'water-drop-ripple water-drop-ripple--delayed', 'water-drop-core']) {
        const element = document.createElement('span');
        element.className = className;
        ripple.appendChild(element);
      }

      layer.appendChild(ripple);

      while (layer.childElementCount > MAX_RIPPLES) {
        layer.firstElementChild.remove();
      }

      const timer = window.setTimeout(() => {
        ripple.remove();
        timers.delete(timer);
      }, RIPPLE_LIFETIME);
      timers.add(timer);
    };

    document.addEventListener('click', handleClick);
    return () => {
      document.removeEventListener('click', handleClick);
      timers.forEach((timer) => window.clearTimeout(timer));
      layer?.replaceChildren();
    };
  }, []);

  return <div ref={layerRef} className="interactive-background" aria-hidden="true" />;
}
