// === UI Logic ===
const screens = document.querySelectorAll('.screen');
const navBtns = document.querySelectorAll('nav button');

function showScreen(id) {
  screens.forEach(s => s.classList.toggle('active', s.id === id));
  navBtns.forEach(b => b.classList.toggle('active', b.dataset.screen === id));
  if (id === 'loops-screen') renderLoopsList();
  if (id === 'figures-screen') renderEnergyChart();
  if (id === 'export-screen') updateExportCount();
  if (id === 'checkin-screen') setupCheckInScreen();
}

navBtns.forEach(btn => btn.addEventListener('click', () => showScreen(btn.dataset.screen)));

function renderEnergyChart() {
  const { days, average } = getEnergyLastSevenDays();
  const svg = document.getElementById('energy-chart');
  const emptyMessage = document.getElementById('energy-chart-empty');
  const averageLabel = document.getElementById('energy-average-label');
  const ns = 'http://www.w3.org/2000/svg';
  const chart = { left: 44, right: 350, top: 16, bottom: 176 };
  const yFor = value => chart.bottom - ((value - 1) / 3) * (chart.bottom - chart.top);
  const xFor = index => chart.left + index * (chart.right - chart.left) / (days.length - 1);
  const makeElement = (name, attributes, text) => {
    const element = document.createElementNS(ns, name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    if (text) element.textContent = text;
    return element;
  };
  const hasData = days.some(day => day.energy !== null);

  svg.replaceChildren();
  svg.setAttribute('aria-label', 'Energy levels over the past seven days');
  svg.classList.toggle('hidden', !hasData);
  emptyMessage.classList.toggle('hidden', hasData);
  averageLabel.textContent = average === null ? '' : `Average energy: ${average.toFixed(1)} / 4`;
  if (!hasData) return;

  for (let level = 1; level <= 4; level++) {
    const y = yFor(level);
    svg.append(
      makeElement('line', { x1: chart.left, y1: y, x2: chart.right, y2: y, stroke: '#D9E1DE', 'stroke-width': 1 }),
      makeElement('text', { x: 30, y: y + 4, 'text-anchor': 'end', fill: '#555', 'font-size': 11 }, String(level))
    );
  }

  if (average !== null) {
    const y = yFor(average);
    svg.append(makeElement('line', {
      x1: chart.left, y1: y, x2: chart.right, y2: y,
      stroke: '#C98880', 'stroke-width': 2, 'stroke-dasharray': '6 4'
    }));
  }

  let segment = [];
  const segments = [];
  const points = [];
  days.forEach((day, index) => {
    const x = xFor(index);
    if (day.energy === null) {
      if (segment.length > 1) segments.push(segment);
      segment = [];
    } else {
      const y = yFor(day.energy);
      const point = { x, y, day };
      segment.push(point);
      points.push(point);
    }
  });
  if (segment.length > 1) segments.push(segment);
  segments.forEach(pointsInSegment => {
    svg.append(makeElement('polyline', {
      points: pointsInSegment.map(point => `${point.x},${point.y}`).join(' '),
      fill: 'none', stroke: '#6F98A0', 'stroke-width': 3,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
  });
  points.forEach(({ x, y, day }) => {
    const point = makeElement('circle', { cx: x, cy: y, r: 4, fill: '#6F98A0' });
    point.append(makeElement('title', {}, `${day.date.toLocaleDateString()}: ${day.energy.toFixed(1)} / 4`));
    svg.append(point);
  });
  days.forEach((day, index) => {
    svg.append(makeElement('text', {
      x: xFor(index), y: 202, 'text-anchor': 'middle', fill: '#555', 'font-size': 10
    }, day.date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })));
  });
}

// Chip selection
document.querySelectorAll('.chips').forEach(container => {
  container.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    if (container.classList.contains('multi')) {
      chip.classList.toggle('selected');
    } else {
      const wasSelected = chip.classList.contains('selected');
      container.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
      if (!wasSelected) chip.classList.add('selected');
    }
  });
});

// Slider value display
document.getElementById('sleep-hours').addEventListener('input', e => {
  document.getElementById('sleep-hours-val').textContent = e.target.value;
});
document.getElementById('energy').addEventListener('input', e => {
  document.getElementById('energy-val').textContent = e.target.value;
});

// Extra work toggle
document.querySelector('[data-field="extraWork"]').addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  document.getElementById('extra-work-minutes').classList.toggle('hidden', chip.dataset.value !== 'yes');
});

// Work section visibility
function setupCheckInScreen() {
  const workSection = document.getElementById('work-section');
  const overrideBtn = document.getElementById('work-override');
  const sleepSection = document.getElementById('sleep-section');

  if (shouldShowWorkSection()) {
    workSection.classList.remove('hidden');
    overrideBtn.classList.add('hidden');
  } else {
    workSection.classList.add('hidden');
    overrideBtn.classList.remove('hidden');
  }

  sleepSection.classList.toggle('hidden', !isFirstCheckInToday());

  renderLoopsCheckIn();
}

document.getElementById('work-override').addEventListener('click', () => {
  document.getElementById('work-section').classList.remove('hidden');
  document.getElementById('work-override').classList.add('hidden');
});

// Loops in check-in
function renderLoopsCheckIn() {
  const list = document.getElementById('loops-checkin-list');
  const loops = getActiveLoops();

  if (loops.length === 0) {
    list.innerHTML = '<p style="color: var(--primary); font-size: 0.9rem;">No active loops</p>';
    return;
  }

  list.innerHTML = loops.map(l => `
    <div class="loop-checkin" data-loop="${l.name}">
      <div class="loop-checkin-header">
        <input type="checkbox" id="loop-${l.name}">
        <label for="loop-${l.name}">${l.name}</label>
      </div>
      <div class="loop-weights chips" data-field="loop-weight-${l.name}">
        <div class="chip" data-value="light">Light</div>
        <div class="chip" data-value="moderate">Moderate</div>
        <div class="chip" data-value="heavy">Heavy</div>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', () => {
      cb.closest('.loop-checkin').classList.toggle('included', cb.checked);
    });
  });

  list.querySelectorAll('.chips').forEach(container => {
    container.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      const wasSelected = chip.classList.contains('selected');
      container.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
      if (!wasSelected) chip.classList.add('selected');
    });
  });
}

// Loops list screen
function renderLoopsList() {
  const list = document.getElementById('loops-list');
  const loops = getActiveLoops();

  if (loops.length === 0) {
    list.innerHTML = '<p style="color: var(--primary);">No active loops</p>';
    return;
  }

  list.innerHTML = loops.map(l => `
    <div class="loop-item">
      <span>${l.name}</span>
      <button data-archive="${l.name}">Archive</button>
    </div>
  `).join('');

  list.querySelectorAll('[data-archive]').forEach(btn => {
    btn.addEventListener('click', () => {
      archiveLoop(btn.dataset.archive);
      renderLoopsList();
    });
  });
}

document.getElementById('add-loop-btn').addEventListener('click', () => {
  const input = document.getElementById('new-loop');
  const name = input.value.trim();
  if (!name) return;
  addLoop(name);
  input.value = '';
  renderLoopsList();
});

// Save check-in
document.getElementById('save-btn').addEventListener('click', () => {
  const getValue = field => {
    const selected = document.querySelector(`[data-field="${field}"] .selected`);
    return selected ? selected.dataset.value : null;
  };
  const getMultiValue = field => {
    return [...document.querySelectorAll(`[data-field="${field}"] .selected`)].map(c => c.dataset.value);
  };

  const extraWork = getValue('extraWork');
  const data = {
    mood: getMultiValue('mood'),
    energy: parseInt(document.getElementById('energy').value),
    food: getMultiValue('food'),
    sleepHours: parseFloat(document.getElementById('sleep-hours').value),
    sleepQuality: getMultiValue('sleepQuality'),
    activeMinutes: parseInt(document.getElementById('active-minutes').value) || null,
    activityType: getMultiValue('activityType'),
    socialized: getMultiValue('socialized'),
    workSocialized: getMultiValue('workSocialized'),
    workUseful: getMultiValue('workUseful'),
    workLocation: getMultiValue('workLocation'),
    workLoad: getMultiValue('workLoad'),
    extraWork: extraWork,
    extraWorkMinutes: extraWork === 'yes' ? (parseInt(document.getElementById('extra-work-mins').value) || null) : null,
    stressSource: document.getElementById('stress-source').value.trim() || null,
    note: document.getElementById('note').value.trim() || null,
    periodPhase: getValue('periodPhase'),
    openLoops: []
  };

  document.querySelectorAll('.loop-checkin.included').forEach(el => {
    const name = el.dataset.loop;
    const weight = el.querySelector('.chip.selected')?.dataset.value || 'moderate';
    data.openLoops.push({ name, weight });
  });

  saveCheckIn(data);

  // Reset form
  document.querySelectorAll('.chip.selected').forEach(c => c.classList.remove('selected'));
  document.querySelectorAll('input[type="number"], input[type="text"], textarea').forEach(i => i.value = '');
  document.getElementById('sleep-hours').value = 5;
  document.getElementById('sleep-hours-val').textContent = '5';
  document.getElementById('energy').value = 3;
  document.getElementById('energy-val').textContent = '3';
  document.querySelectorAll('.loop-checkin').forEach(el => {
    el.classList.remove('included');
    el.querySelector('input[type="checkbox"]').checked = false;
  });
  document.getElementById('extra-work-minutes').classList.add('hidden');

  alert('Saved!');
  setupCheckInScreen();
});

// Export
function updateExportCount() {
  const count = getCheckIns().length;
  document.getElementById('export-count').textContent = `${count} check-in${count !== 1 ? 's' : ''} stored`;
}

document.getElementById('export-btn').addEventListener('click', () => {
  const csv = exportCSV();
  if (!csv) {
    alert('No check-ins to export');
    return;
  }

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mood-checkins-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

// Init
setupCheckInScreen();
updateExportCount();

// Service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
