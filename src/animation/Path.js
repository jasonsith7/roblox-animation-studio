/**
 * A smooth 2D path on the ground plane (x, z) built from waypoints with a
 * Catmull-Rom spline, then re-parameterised by arc length so that
 * sample(distance) moves at constant speed.
 */
export class Path2D {
  constructor(points, { samplesPerSegment = 24 } = {}) {
    if (!Array.isArray(points) || points.length < 2) throw new Error('Path2D needs at least 2 points');
    const pts = [points[0], ...points, points[points.length - 1]];
    const poly = [];
    for (let i = 1; i < pts.length - 2; i++) {
      for (let s = 0; s < samplesPerSegment; s++) {
        poly.push(catmullRom(pts[i - 1], pts[i], pts[i + 1], pts[i + 2], s / samplesPerSegment));
      }
    }
    poly.push(points[points.length - 1].slice());

    // Drop zero-length segments so every segment has a direction.
    this._pts = [poly[0]];
    for (let i = 1; i < poly.length; i++) {
      const prev = this._pts[this._pts.length - 1];
      if (Math.hypot(poly[i][0] - prev[0], poly[i][1] - prev[1]) > 1e-9) this._pts.push(poly[i]);
    }
    if (this._pts.length < 2) throw new Error('Path2D points are all identical');

    this._cum = [0];
    for (let i = 1; i < this._pts.length; i++) {
      const a = this._pts[i - 1];
      const b = this._pts[i];
      this._cum.push(this._cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this._cum[this._cum.length - 1];
  }

  /** Position and heading at a distance along the path. yaw = atan2(dx, dz). */
  sample(distance) {
    const s = Math.min(this.length, Math.max(0, distance));
    let lo = 0;
    let hi = this._cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this._cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const a = this._pts[lo];
    const b = this._pts[lo + 1];
    const segLen = this._cum[lo + 1] - this._cum[lo];
    const u = (s - this._cum[lo]) / segLen;
    const dx = (b[0] - a[0]) / segLen;
    const dz = (b[1] - a[1]) / segLen;
    return {
      x: a[0] + (b[0] - a[0]) * u,
      z: a[1] + (b[1] - a[1]) * u,
      dx,
      dz,
      yaw: Math.atan2(dx, dz),
    };
  }
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}
