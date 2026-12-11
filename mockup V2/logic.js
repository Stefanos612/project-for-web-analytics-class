'use strict';

let cachedOilLeakImageUrl = null;
function getTestCaseImageUrl() {
  if (cachedOilLeakImageUrl) return cachedOilLeakImageUrl;
  const w = 640;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Garage concrete floor base with daylight gradient from background opening
  const floorGrad = ctx.createLinearGradient(0, 120, 0, h);
  floorGrad.addColorStop(0.00, '#c8c2ba');
  floorGrad.addColorStop(0.18, '#a39b91');
  floorGrad.addColorStop(0.42, '#736b62');
  floorGrad.addColorStop(0.75, '#575049');
  floorGrad.addColorStop(1.00, '#46403a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 0, w, h);

  // Bright sunlit doorway glow in upper-middle background
  const glow = ctx.createRadialGradient(355, 162, 10, 355, 168, 175);
  glow.addColorStop(0.0, 'rgba(255, 251, 245, 0.96)');
  glow.addColorStop(0.35, 'rgba(241, 234, 224, 0.65)');
  glow.addColorStop(1.0, 'rgba(115, 107, 98, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(140, 60, 440, 210);

  // Subtle concrete texture grain & expansion joint
  ctx.strokeStyle = 'rgba(35, 30, 26, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 226);
  ctx.lineTo(w, 236);
  ctx.stroke();

  for (let i = 0; i < 900; i++) {
    const rx = (i * 197) % w;
    const ry = 140 + ((i * 131) % (h - 140));
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,12,10,0.055)';
    ctx.fillRect(rx, ry, 2, 1.5);
  }

  // Front-left tire & wheel arch in upper-left background (soft blurred silhouette)
  ctx.save();
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = '#181615';
  ctx.beginPath();
  ctx.ellipse(135, 118, 128, 72, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Rim highlight inside tire
  ctx.fillStyle = '#e7e2da';
  ctx.beginPath();
  ctx.ellipse(105, 134, 15, 11, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Soft cast shadow under vehicle
  const underShadow = ctx.createLinearGradient(0, 95, 0, 205);
  underShadow.addColorStop(0, 'rgba(15, 13, 12, 0.72)');
  underShadow.addColorStop(0.6, 'rgba(25, 22, 20, 0.28)');
  underShadow.addColorStop(1, 'rgba(25, 22, 20, 0)');
  ctx.fillStyle = underShadow;
  ctx.fillRect(0, 95, w, 110);
  ctx.restore();

  // Vehicle underbody / splash shield across top edge
  ctx.save();
  ctx.filter = 'blur(1.5px)';
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, 125);
  bodyGrad.addColorStop(0.0, '#1e1f22');
  bodyGrad.addColorStop(0.65, '#3b3c40');
  bodyGrad.addColorStop(0.92, '#5a5856');
  bodyGrad.addColorStop(1.0, '#2a2827');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, 122);
  ctx.quadraticCurveTo(330, 136, 0, 102);
  ctx.closePath();
  ctx.fill();

  // Undertray fasteners / bolts
  ctx.fillStyle = '#151517';
  [178, 438].forEach(bx => {
    ctx.beginPath();
    ctx.ellipse(bx, 68, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Dark motor oil puddle on the garage floor (organic shape matching oil_leak_2.jpg)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  const puddleGrad = ctx.createRadialGradient(340, 275, 18, 350, 278, 185);
  puddleGrad.addColorStop(0.0, '#070504');
  puddleGrad.addColorStop(0.65, '#120c08');
  puddleGrad.addColorStop(0.92, '#1f140d');
  puddleGrad.addColorStop(1.0, '#0c0806');

  ctx.fillStyle = puddleGrad;
  ctx.beginPath();
  ctx.moveTo(190, 286);
  ctx.bezierCurveTo(212, 274, 224, 260, 262, 260);
  ctx.bezierCurveTo(295, 260, 315, 250, 355, 248);
  ctx.bezierCurveTo(402, 246, 446, 252, 476, 264);
  ctx.bezierCurveTo(506, 274, 535, 280, 518, 290);
  ctx.bezierCurveTo(498, 300, 444, 294, 412, 298);
  ctx.bezierCurveTo(382, 302, 356, 306, 326, 296);
  ctx.bezierCurveTo(296, 286, 274, 295, 242, 295);
  ctx.bezierCurveTo(210, 295, 178, 293, 190, 286);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp liquid meniscus rim & glossy oil surface reflection
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 222, 210, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(192, 289);
  ctx.bezierCurveTo(222, 296, 268, 294, 302, 291);
  ctx.bezierCurveTo(338, 298, 384, 304, 424, 296);
  ctx.bezierCurveTo(465, 291, 505, 296, 519, 288);
  ctx.stroke();

  // Ambient sky/light reflection sheen on top of oil puddle
  const sheenGrad = ctx.createLinearGradient(250, 252, 460, 285);
  sheenGrad.addColorStop(0.0, 'rgba(255, 248, 238, 0.14)');
  sheenGrad.addColorStop(0.5, 'rgba(214, 198, 178, 0.22)');
  sheenGrad.addColorStop(1.0, 'rgba(255, 248, 238, 0.06)');
  ctx.fillStyle = sheenGrad;
  ctx.beginPath();
  ctx.ellipse(362, 266, 98, 11, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  cachedOilLeakImageUrl = canvas.toDataURL('image/jpeg', 0.9);
  return cachedOilLeakImageUrl;
}

const cachedSimPhotoUrls = {};
function getSimPhotoUrl(sampleId) {
  if (!sampleId || sampleId === 'fluid_photo') return getTestCaseImageUrl();
  if (cachedSimPhotoUrls[sampleId]) return cachedSimPhotoUrls[sampleId];

  const w = 640;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Dark instrument cluster / diagnostic backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#090d16');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle dashboard bezel rings
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(320, 210, 145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(320, 210, 128, 0, Math.PI * 2);
  ctx.stroke();

  const themes = {
    cel_photo: { color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.28)', code: 'CHECK ENGINE', sub: 'MIL / OBD-II' },
    temp_high_photo: { color: '#f43f5e', glow: 'rgba(244, 63, 94, 0.30)', code: 'TEMP 120°C', sub: 'COOLANT ALERT' },
    battery_lamp_photo: { color: '#f43f5e', glow: 'rgba(244, 63, 94, 0.30)', code: '11.4V · [ -  + ]', sub: 'CHARGING FAULT' },
    tire_wear_photo: { color: '#fbbf24', glow: 'rgba(251, 191, 36, 0.28)', code: '(!) 1.5 BAR', sub: 'TIRE / TREAD' },
    exhaust_smoke_photo: { color: '#fb923c', glow: 'rgba(251, 146, 60, 0.28)', code: 'DPF / EXHAUST', sub: 'SOOT / EMISSIONS' }
  };
  const th = themes[sampleId] || themes.cel_photo;

  const rad = ctx.createRadialGradient(320, 195, 12, 320, 195, 125);
  rad.addColorStop(0, th.glow);
  rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(160, 60, 320, 280);

  ctx.fillStyle = th.color;
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(th.code, 320, 205);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px Inter, system-ui, sans-serif';
  ctx.fillText(th.sub, 320, 236);

  cachedSimPhotoUrls[sampleId] = canvas.toDataURL('image/jpeg', 0.88);
  return cachedSimPhotoUrls[sampleId];
}

function makeDemoProfile() {
  return {
    mode: 'demo',
    nameByLang: { el: 'Μάρκος Δ.', en: 'Markos D.' },
    email: 'markos@example.gr',
    savedVehicle: {
      vin: '',
      make: 'VW',
      model: 'Golf',
      engine: '1.4 TSI',
      trans: 'manual',
      year: '2018'
    },
    history: [
      {
        id: 'hist-demo-1',
        dateByLang: { el: '14 Οκτ 2026', en: '14 Oct 2026' },
        vehicleLabel: 'VW Golf · 1.4 TSI · 2018',
        scenarioId: 'engine',
        traffic: 'green',
        mileage: null
      }
    ]
  };
}

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function computeDiagnosis(state) {
  const scores = {
    brakes: 0,
    engine: 0,
    leak: 0,
    transmission: 0,
    suspension: 0,
    cooling: 0,
    battery: 0,
    tires: 0,
    exhaust: 0
  };

  const has = (arr, item) => arr.includes(item);
  const hasWheelZone = state.zones.some(z => z.startsWith('wheel-'));

  // 1. Zones scoring
  for (const z of state.zones) {
    if (z.startsWith('wheel-')) {
      scores.brakes += 32;
      scores.suspension += 30;
      scores.tires += 30;
    }
    if (z === 'engine') {
      scores.engine += 24;
      scores.cooling += 24;
      scores.battery += 24;
      scores.leak += 10;
    }
    if (z === 'underbody') {
      scores.leak += 24;
      scores.transmission += 22;
      scores.exhaust += 20;
      scores.suspension += 10;
    }
    if (z === 'rear') {
      scores.exhaust += 28;
      scores.brakes += 12;
      scores.leak += 8;
    }
  }

  // 2. When scoring
  for (const w of state.when) {
    if (w === 'braking') {
      scores.brakes += 40;
    }
    if (w === 'idle') {
      scores.engine += 16;
      scores.cooling += 22;
      scores.battery += 26;
      scores.exhaust += 16;
    }
    if (w === 'accel') {
      scores.transmission += 18;
      scores.engine += 18;
      scores.cooling += 18;
      scores.tires += 20;
      scores.exhaust += 22;
    }
    if (w === 'turning') {
      scores.suspension += 26;
      scores.tires += 24;
      scores.brakes += 10;
    }
    if (w === 'bumps') {
      scores.suspension += 36;
      scores.tires += 12;
      scores.brakes += 8;
    }
  }

  // 3. What (symptoms) scoring
  for (const s of state.what) {
    if (s === 'squeal') {
      scores.brakes += 36;
      scores.tires += 22;
    }
    if (s === 'grinding') {
      scores.brakes += 22;
      scores.suspension += 28;
      scores.exhaust += 22;
      scores.transmission += 14;
    }
    if (s === 'vibration') {
      scores.tires += 28;
      scores.suspension += 24;
      scores.brakes += 16;
      scores.engine += 12;
      scores.transmission += 10;
    }
    if (s === 'shift_issue') {
      scores.transmission += 55;
    }
    if (s === 'power_loss') {
      scores.engine += 34;
      scores.cooling += 28;
      scores.exhaust += 32;
    }
    if (s === 'cel') {
      scores.engine += 52;
      scores.exhaust += 20;
    }
    if (s === 'fluid_leak') {
      scores.leak += 58;
      scores.cooling += 30;
    }
    if (s === 'burning_smell') {
      scores.cooling += 30;
      scores.exhaust += 26;
      scores.brakes += 16;
      scores.transmission += 18;
      scores.leak += 14;
    }
    if (s === 'start_issue') {
      scores.battery += 60;
    }
  }

  // Combination synergy boosts for clear multi-clue signatures
  if (hasWheelZone && (has(state.when, 'bumps') || has(state.when, 'turning')) && (has(state.what, 'grinding') || has(state.what, 'vibration'))) {
    scores.suspension += 14;
  }
  if (hasWheelZone && (has(state.when, 'accel') || has(state.when, 'turning')) && (has(state.what, 'vibration') || has(state.what, 'squeal'))) {
    scores.tires += 14;
  }
  if (has(state.zones, 'engine') && (has(state.when, 'idle') || has(state.when, 'accel')) && (has(state.what, 'burning_smell') || has(state.what, 'fluid_leak'))) {
    scores.cooling += 14;
  }
  if (has(state.zones, 'engine') && (has(state.when, 'accel') || has(state.when, 'idle')) && has(state.what, 'power_loss')) {
    scores.engine += 14;
  }
  if (has(state.zones, 'engine') && has(state.when, 'idle') && has(state.what, 'start_issue')) {
    scores.battery += 14;
  }
  if ((has(state.zones, 'rear') || has(state.zones, 'underbody')) && (has(state.when, 'accel') || has(state.when, 'idle')) && (has(state.what, 'power_loss') || has(state.what, 'burning_smell') || has(state.what, 'grinding'))) {
    scores.exhaust += 14;
  }

  // 4. Simulated audio samples
  if (state.audio.status === 'ready' && state.audio.source === 'sim') {
    if (state.audio.sampleId === 'brake_squeal') scores.brakes += 38;
    if (state.audio.sampleId === 'engine_rough') scores.engine += 38;
    if (state.audio.sampleId === 'gear_clunk') scores.transmission += 38;
    if (state.audio.sampleId === 'suspension_thud') scores.suspension += 38;
    if (state.audio.sampleId === 'cooling_fan') scores.cooling += 38;
    if (state.audio.sampleId === 'battery_crank') scores.battery += 38;
    if (state.audio.sampleId === 'tire_hum') scores.tires += 38;
    if (state.audio.sampleId === 'exhaust_rattle') scores.exhaust += 38;
  }

  // 5. Simulated photo samples
  if (state.photo.status === 'ready' && state.photo.source === 'sim') {
    if (state.photo.sampleId === 'cel_photo') scores.engine += 38;
    if (state.photo.sampleId === 'fluid_photo') scores.leak += 38;
    if (state.photo.sampleId === 'temp_high_photo') scores.cooling += 38;
    if (state.photo.sampleId === 'battery_lamp_photo') scores.battery += 38;
    if (state.photo.sampleId === 'tire_wear_photo') scores.tires += 38;
    if (state.photo.sampleId === 'exhaust_smoke_photo') scores.exhaust += 38;
  }

  // 6. Test case file attachment
  if (state.fileAttachment && state.fileAttachment.simulated) {
    scores.leak += 35;
  }

  // 7. Free-text keywords (Greek + English)
  const txt = normText(state.freeText);
  if (/(φρεν|τακακ|δισκοπλ|τσιριγ|brake|pad|rotor|squeal)/.test(txt)) scores.brakes += 34;
  if (/(διαρρο|υγρ|σταζ|κηλιδ|λαδ|παραφλ|ψυκτικ|leak|puddle|drip|coolant|oil)/.test(txt)) scores.leak += 34;
  if (/(λυχνι|λαμπακ|κινητηρ|ρεταρ|μπερδευ|δεν τραβα|σβην|μπουζ|πολλαπλασιαστ|αισθητηρ|check engine|misfire|coil|sensor|stall)/.test(txt)) scores.engine += 34;
  if (/(κιβωτ|σασμαν|συμπλεκτ|ταχυτητ|πατιναρ|clutch|gear|shift|transmission)/.test(txt)) scores.transmission += 34;
  if (/(αναρτησ|αμορτισερ|ψαλιδ|ακρομπαρ|γδουπ|λακκουβ|τιμον|τραβαει|σινεμπλοκ|ζαμφορ|suspension|shock|strut|bushing|tie rod|clunk|pothole|steering)/.test(txt)) scores.suspension += 36;
  if (/(θερμοκρασι|υπερθερμανσ|ψυγει|παραφλ|ατμ|βεντιλατερ|θερμοστατ|βραζ|overheat|temperature|radiator|steam|fan|thermostat|boil)/.test(txt)) scores.cooling += 36;
  if (/(μπαταρι|μιζ|δυναμ|δεν παιρν|ρευμ|φωτ|εκκινησ|battery|starter|alternator|crank|won't start|wont start|voltage|flicker)/.test(txt)) scores.battery += 36;
  if (/(λαστιχ|ελαστικ|ζαντ|ζυγοσταθμισ|ευθυγραμμισ|τρεμει το τιμον|πιεσ|φουσκ|σκισιμ|ξεφουσκ|tire|tyre|rim|balanc|alignment|shimmy|puncture|bulge|flat)/.test(txt)) scores.tires += 36;
  if (/(εξατμισ|καταλυτ|dpf|gpf|egr|καπν|θορυβος απο πισω|μπουκωμεν|καυσαερι|σπιραλ|exhaust|catalytic|catalyst|muffler|smoke|fumes|soot)/.test(txt)) scores.exhaust += 36;

  // Safety priority tie-break order
  const priorityOrder = ['leak', 'brakes', 'cooling', 'suspension', 'tires', 'transmission', 'battery', 'engine', 'exhaust'];
  const maxScore = Math.max(...priorityOrder.map(k => scores[k]));

  let winner = 'engine';
  let tieBreakUsed = false;

  if (maxScore === 0) {
    winner = 'engine';
  } else {
    const contenders = priorityOrder.filter(k => maxScore - scores[k] <= 10 && scores[k] > 0);
    winner = contenders[0];
    tieBreakUsed = contenders.length > 1;
  }

  // Traffic light severity per scenario
  let traffic = 'amber';

  if (winner === 'brakes') {
    if ((has(state.what, 'grinding') && has(state.what, 'burning_smell')) || has(state.what, 'fluid_leak')) {
      traffic = 'red';
    } else if (!has(state.what, 'squeal') && !has(state.what, 'grinding') && !has(state.what, 'vibration') && !has(state.what, 'burning_smell')) {
      traffic = 'green';
    } else {
      traffic = 'amber';
    }
  } else if (winner === 'engine') {
    if (has(state.what, 'burning_smell') || /(αναβοσβ|καπν|flash|smoke)/.test(txt)) {
      traffic = 'red';
    } else if (has(state.what, 'power_loss') || has(state.what, 'vibration') || /(ρεταρ|μπερδευ|δεν τραβα|σβην|misfire|stall)/.test(txt)) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  } else if (winner === 'leak') {
    traffic = 'red';
  } else if (winner === 'transmission') {
    if (has(state.what, 'burning_smell') || has(state.what, 'fluid_leak')) {
      traffic = 'red';
    } else if (has(state.what, 'shift_issue') || has(state.what, 'grinding') || has(state.what, 'vibration')) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  } else if (winner === 'suspension') {
    if (has(state.what, 'fluid_leak') || /(εντον|ασταθει|κοπηκ|διαρρο|severe|unstable|snap|leak)/.test(txt)) {
      traffic = 'red';
    } else if (has(state.what, 'grinding') || has(state.what, 'vibration') || /(χτυπημ|γδουπ|τρεμουλ|τραβαει|clunk|thud|shake|pull)/.test(txt)) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  } else if (winner === 'cooling') {
    if (
      has(state.what, 'burning_smell') ||
      has(state.what, 'fluid_leak') ||
      (state.photo.status === 'ready' && state.photo.source === 'sim' && state.photo.sampleId === 'temp_high_photo') ||
      /(κοκκιν|βραζ|ατμ|υπερθερμαν|red|boil|steam|overheat)/.test(txt)
    ) {
      traffic = 'red';
    } else if (has(state.what, 'power_loss') || /(θερμοκρασι|βεντιλατερ|temperature|fan)/.test(txt)) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  } else if (winner === 'battery') {
    if (
      (state.photo.status === 'ready' && state.photo.source === 'sim' && state.photo.sampleId === 'battery_lamp_photo') ||
      /(κοκκιν|εν κινησ|σβην|εσβησ|red|while driving|stall|died)/.test(txt)
    ) {
      traffic = 'red';
    } else if (has(state.what, 'start_issue') || /(τρεμοπαιζ|φωτ|δυσκολ|εκκινησ|δεν παιρν|flicker|dim|hard start|crank)/.test(txt)) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  } else if (winner === 'tires') {
    if (
      (state.photo.status === 'ready' && state.photo.source === 'sim' && state.photo.sampleId === 'tire_wear_photo') ||
      /(σκισιμ|φουσκ|ξεφουσκ|κλαταρ|tear|cut|bulge|flat|blowout)/.test(txt)
    ) {
      traffic = 'red';
    } else if (has(state.what, 'vibration') || has(state.what, 'squeal') || /(τρεμουλ|τρεμει|shimmy|vibrat|shake)/.test(txt)) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  } else if (winner === 'exhaust') {
    if (
      (state.photo.status === 'ready' && state.photo.source === 'sim' && state.photo.sampleId === 'exhaust_smoke_photo') ||
      /(καπν|καυσαερι|καμπιν|σερνετ|κρεμετ|smoke|fumes|cabin|drag|hanging)/.test(txt)
    ) {
      traffic = 'red';
    } else if (
      has(state.what, 'power_loss') ||
      has(state.what, 'cel') ||
      has(state.what, 'burning_smell') ||
      has(state.what, 'grinding') ||
      /(dpf|μπουκωμεν|clog|limp)/.test(txt)
    ) {
      traffic = 'amber';
    } else {
      traffic = 'green';
    }
  }

  // Upgrade severity when a simulated fault audio sample is attached
  if (state.audio.status === 'ready' && state.audio.source === 'sim') {
    if (winner === 'cooling' && state.audio.sampleId === 'cooling_fan') {
      traffic = 'red';
    } else if (traffic === 'green') {
      traffic = 'amber';
    }
  }

  const rawMileage = String(state.vehicle.mileage || '').replace(/[^\d]/g, '').trim();
  const mileageNum = rawMileage ? Math.max(0, parseInt(rawMileage, 10) || 0) : null;

  return {
    scenarioId: winner,
    traffic,
    scores,
    tieBreakUsed,
    mileage: mileageNum
  };
}