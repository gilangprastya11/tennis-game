import { isAvatar } from '../../../shared/avatar.js';

/** h('div.a.b', { onclick, ... }, ...children) */
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'),
    e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'class') e.className += ` ${v}`;
    else if (k in e && k !== 'list' && k !== 'style') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

const pictures = new Map(),
  BLANK = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/%3E';

/** Portrait of a ready-made character (a file) or of someone's own avatar (drawn on this device). */
export function face(c, cls = '') {
  const own = isAvatar(c),
    e = h('img.face', {
      src: own ? (pictures.get(c) ?? BLANK) : `/assets/faces/${c}.webp`,
      alt: '',
      class: cls,
      draggable: false,
    });
  if (own && !pictures.has(c))
    import('../players/studio.js')
      .then((s) => s.portrait(c))
      .then((url) => {
        if (pictures.size > 100) pictures.clear();
        pictures.set(c, url);
        e.src = url;
      })
      .catch((err) => console.warn('portrait', err));
  return e;
}
