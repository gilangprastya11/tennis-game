// Small pictures of the court as each camera sees it. Drawn with real perspective on a real-size court (metres).
const W = 132,
  H = 78;
const COLOR = {
  ground: '#1f7a68',
  court: '#38a873',
  line: '#fff',
  ink: '#0b2f3c',
  orange: '#ffb81c',
  purple: '#8f74ff',
};

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((v) => v / Math.hypot(...a));

/** Returns a function that turns a point on court into [x, y, size of one metre] in the picture. */
function lens({ eye, at, zoom, width, left }) {
  const forward = unit(sub(at, eye)),
    right = unit(cross(forward, [0, 1, 0])),
    up = cross(right, forward);
  return (x, y, z) => {
    const d = sub([x, y, z], eye),
      k = (zoom * H) / dot(d, forward);
    return [left + width / 2 + dot(d, right) * k, H / 2 - dot(d, up) * k, k];
  };
}

function player(project, x, z, color) {
  const [px, py, metre] = project(x, 0, z),
    s = Math.max(metre * 1.35, 4.6); // people far away stay big enough to see
  return `<ellipse cx="${px}" cy="${py}" rx="${s * 0.72}" ry="${s * 0.26}" fill="${COLOR.ink}" opacity=".35"/>
    <path d="M${px - s * 0.5} ${py}q0-${s * 1.25} ${s * 0.5}-${s * 1.25}t${s * 0.5} ${s * 1.25}Z" fill="${color}"/>
    <circle cx="${px}" cy="${py - s * 1.5}" r="${s * 0.42}" fill="${color}"/>`;
}

function scene({ eye, at, zoom, width = W, left = 0 }) {
  const project = lens({ eye, at, zoom, width, left });
  const point = (p) =>
    project(...p)
      .slice(0, 2)
      .map((v) => v.toFixed(1))
      .join(' ');
  const line = (...points) => `M${points.map(point).join('L')}`;
  const across = (z) => line([-4.1, 0, z], [4.1, 0, z]);
  const along = (x, z) => line([x, 0, -z], [x, 0, z]);

  const court = `${line([-5.5, 0, -11.9], [5.5, 0, -11.9], [5.5, 0, 11.9], [-5.5, 0, 11.9])}Z`;
  const lines = court + along(-4.1, 11.9) + along(4.1, 11.9) + across(-6.4) + across(6.4) + along(0, 6.4);
  const net = `<path d="${line([-6, 0, 0], [6, 0, 0], [6, 1.1, 0], [-6, 1.1, 0])}Z" fill="${COLOR.ink}" opacity=".55"/>
    <path d="${line([-6, 1.1, 0], [6, 1.1, 0])}" stroke="${COLOR.line}" stroke-width="1.6"/>`;
  const people = [
    { x: 2.2, z: 10.2, color: COLOR.orange },
    { x: -2.2, z: -10.2, color: COLOR.purple },
  ].sort((a, b) => project(a.x, 0, a.z)[2] - project(b.x, 0, b.z)[2]); // the far one is drawn first
  const [far, near] = people.map((p) => player(project, p.x, p.z, p.color));

  return `<svg x="${left}" width="${width}" height="${H}" viewBox="${left} 0 ${width} ${H}"><g stroke="none">
    <rect x="${left}" width="${width}" height="${H}" fill="${COLOR.ground}"/>
    <path d="${court}" fill="${COLOR.court}"/>
    <path d="${lines}" fill="none" stroke="${COLOR.line}" stroke-linejoin="round"/>
    ${far}${net}${near}</g></svg>`;
}

const picture = (...scenes) => `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${scenes.join('')}</svg>`;
/** From behind one end: 1 is the orange end, -1 the purple end. */
const behind = (end, o) => scene({ eye: [0, 15, 24 * end], at: [0, 0, 1.6 * end], zoom: 1.18, ...o });

export const PICTURES = {
  0: picture(behind(1)),
  1: picture(behind(-1)),
  split: picture(behind(1, { zoom: 0.98, width: 65 }), behind(-1, { zoom: 0.98, width: 65, left: 67 })),
  tv: picture(scene({ eye: [-17, 19, 0], at: [0.6, 0, 0], zoom: 1.15 })),
};
