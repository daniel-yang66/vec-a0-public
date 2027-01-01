const snap = (val) => Math.round(val * 4) / 4;
const key = (lat, lon) => `${lat.toFixed(2)}_${lon.toFixed(2)}`;

export function PreProcessWaypoints(waypoints) {
  const routeCells = new Map();
  for (const wp of waypoints) {
    const sLat = snap(wp.lat);
    const sLon = snap(wp.lon);
    routeCells.set(key(sLat, sLon), { lat: sLat, lon: sLon });
  }

  // 2. Add N/S/E/W neighbors needed for horizontal gradients
  const queryPoints = new Map();
  const offsets = [
    [0, 0],
    [0.25, 0],
    [-0.25, 0],
    [0, 0.25],
    [0, -0.25],
  ];

  for (const { lat, lon } of routeCells.values()) {
    for (const [dLat, dLon] of offsets) {
      const nLat = snap(lat + dLat);
      const nLon = snap(lon + dLon);
      const k = key(nLat, nLon);
      queryPoints.set(k, { lat: nLat, lon: nLon, name: k });
    }
  }

  return { qry: queryPoints, rt: routeCells };
}

function calcTurb(lat, lon, grid, alt1, alt2, alt3) {
  const c = grid.get(key(lat, lon));
  const n = grid.get(key(snap(lat + 0.25), lon));
  const s = grid.get(key(snap(lat - 0.25), lon));
  const e = grid.get(key(lat, snap(lon + 0.25)));
  const w = grid.get(key(lat, snap(lon - 0.25)));

  if (!c || !n || !s || !e || !w) return null;

  const uE = e[`UGRD|${alt1}|`],
    uW = w[`UGRD|${alt1}|`];
  const uN = n[`UGRD|${alt1}|`],
    uS = s[`UGRD|${alt1}|`];
  const vE = e[`VGRD|${alt1}|`],
    vW = w[`VGRD|${alt1}|`];
  const vN = n[`VGRD|${alt1}|`],
    vS = s[`VGRD|${alt1}|`];
  const uTop = c[`UGRD|${alt2}|`],
    uBot = c[`UGRD|${alt3}|`];
  const vTop = c[`VGRD|${alt2}|`],
    vBot = c[`VGRD|${alt3}|`];
  const hTop = c[`HGT|${alt2}|`],
    hBot = c[`HGT|${alt3}|`];

  if (
    ![uE, uW, uN, uS, vE, vW, vN, vS, uTop, uBot, vTop, vBot, hTop, hBot].every(
      Number.isFinite,
    )
  ) {
    return null;
  }

  // Distance in meters across the 0.50° span (clamp lat at ±80° to prevent dx -> 0 near poles)
  const clampedLat = Math.max(-80, Math.min(80, lat));
  const dy = 0.5 * 111132;
  const dx = 0.5 * 111320 * Math.cos((clampedLat * Math.PI) / 180);

  // Horizontal wind changes (partials) at cruise pressure level
  const du_dx = (uE - uW) / dx;
  const du_dy = (uN - uS) / dy;
  const dv_dx = (vE - vW) / dx;
  const dv_dy = (vN - vS) / dy;

  // Stretching + shearing deformation & horizontal convergence
  const def = Math.hypot(dv_dx + du_dy, du_dx - dv_dy);
  const cvg = -(du_dx + dv_dy);

  // Vertical wind shear between alt2 and alt3
  const dz = Math.abs(hTop - hBot);
  const vws = dz > 0 ? Math.hypot(uTop - uBot, vTop - vBot) / dz : 0;

  return {
    ellrod: Math.max(0, vws * (def + cvg) * 1e7),
    vvel: mapVvelToEllrodScale(c[`VVEL|${alt1}|`]),
  };
}

function mapVvelToEllrodScale(vvel) {
  const absVvel = Math.abs(vvel ?? 0);
  if (absVvel <= 0.3) return 0;
  return Math.min(7.5, ((absVvel - 0.3) / 1.2) * 7.5);
}

function getSeverity(val) {
  if (val >= 12) return "Severe";
  if (val >= 8) return "Moderate";
  if (val >= 4) return "Light-Moderate";
  return "Smooth";
}

export function ProcessTurbComp(waypoints, rows, routeCells, alt1, alt2, alt3) {
  const grid = new Map(rows.map((r) => [r.name, r]));

  // Compute Ellrod TI2 + VVEL once per unique route cell
  const cellScores = new Map();
  for (const [k, { lat, lon }] of routeCells.entries()) {
    const res = calcTurb(lat, lon, grid, alt1, alt2, alt3);
    if (!res) continue;

    const score = Math.max(res.ellrod, res.vvel);
    cellScores.set(k, {
      score,
      ellrod: res.ellrod,
      vvel: res.vvel,
      driver: res.vvel > res.ellrod && res.vvel >= 4 ? "VVEL" : "Ellrod",
      severity: getSeverity(score),
    });
  }

  // Attach scores back to all original waypoints
  return waypoints.map((wp) => {
    const entry = cellScores.get(key(snap(wp.lat), snap(wp.lon)));
    return {
      ...wp,
      score: entry ? entry.score : null,
      severity: entry ? entry.severity : "Unknown",
      driver: entry ? entry.driver : null,
      vvel: entry ? entry.vvel : null,
      ellrod: entry ? entry.ellrod : null,
    };
  });
}
