// Safe LocalStorage Loader
function loadFromStorage(key, fallback) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch (err) {
    console.warn("Storage reset due to invalid JSON:", key);
    return fallback;
  }
}

// Initial State
let medicines = loadFromStorage('medicare_meds', [
  {
    id: 1,
    name: 'Vitamin D3 60K',
    dosage: '1 Capsule',
    slot: 'Morning',
    time: '09:00',
    meal: 'After Meal',
    stock: 12,
    notes: 'Take with milk or water',
    takenToday: false
  },
  {
    id: 2,
    name: 'Paracetamol 500mg',
    dosage: '1 Tablet',
    slot: 'Night',
    time: '21:00',
    meal: 'After Meal',
    stock: 4,
    notes: 'Only if mild fever',
    takenToday: false
  }
]);

let waterCount = parseInt(localStorage.getItem('medicare_water'), 10) || 0;
let vitalsLog = loadFromStorage('medicare_vitals', []);
let currentLang = 'en';
let activeAlarmMedId = null;
let triggeredMinutes = new Set();
let sharedAudioCtx = null;

// Translations (English & Hindi)
const i18n = {
  en: {
    appTitle: 'MediCare+',
    appSubtitle: 'Health & Medicine Reminder',
    testAlarm: '🔔 Test Alert',
    todayProgress: "Today's Medicine Progress",
    addMedicineTitle: '➕ Add New Medicine',
    medName: 'Medicine Name *',
    dosage: 'Dosage *',
    timeSlot: 'Time of Day',
    exactTime: 'Reminder Time *',
    mealInstruction: 'Meal Instruction',
    stockCount: 'Total Pills in Stock',
    notes: 'Notes (Optional)',
    saveMedBtn: 'Save Reminder',
    scheduleTitle: "📋 Today's Schedule",
    resetDay: 'Reset Today',
    waterTitle: '💧 Daily Water Intake',
    waterGoal: 'Goal: 8 Glasses (2 Liters)',
    vitalsTitle: '❤️ Health Vitals Log',
    logVitalsBtn: 'Log Vitals',
    inventoryTitle: '📦 Medicine Stock'
  },
  hi: {
    appTitle: 'मेडीकेयर+ (MediCare+)',
    appSubtitle: 'स्वास्थ्य और दवा रिमाइंडर',
    testAlarm: '🔔 अलार्म टेस्ट करें',
    todayProgress: 'आज की दवाइयों की प्रगति',
    addMedicineTitle: '➕ नई दवा जोड़ें',
    medName: 'दवा का नाम *',
    dosage: 'खुराक (Dosage) *',
    timeSlot: 'दिन का समय',
    exactTime: 'रिमाइंडर समय *',
    mealInstruction: 'भोजन निर्देश',
    stockCount: 'कुल गोलियों का स्टॉक',
    notes: 'नोट्स (वैकल्पिक)',
    saveMedBtn: 'रिमाइंडर सेव करें',
    scheduleTitle: '📋 आज का शेड्यूल',
    resetDay: 'आज का रीसेट करें',
    waterTitle: '💧 दैनिक पानी का सेवन',
    waterGoal: 'लक्ष्य: 8 गिलास (2 लीटर)',
    vitalsTitle: '❤️ स्वास्थ्य जांच रिकॉर्ड',
    logVitalsBtn: 'रिकॉर्ड सेव करें',
    inventoryTitle: '📦 दवाइयों का स्टॉक'
  }
};

// Safe Beep Sound (Handles Browser Autoplay Policy)
function playBeepSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume();
    }

    const oscillator = sharedAudioCtx.createOscillator();
    const gainNode = sharedAudioCtx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, sharedAudioCtx.currentTime);
    gainNode.gain.setValueAtTime(0.25, sharedAudioCtx.currentTime);

    oscillator.connect(gainNode);
    gainNode.connect(sharedAudioCtx.destination);

    oscillator.start();
    oscillator.stop(sharedAudioCtx.currentTime + 0.5);
  } catch (error) {
    console.warn('Audio alert blocked until user clicks on page:', error);
  }
}

// Save Data
function saveData() {
  localStorage.setItem('medicare_meds', JSON.stringify(medicines));
  localStorage.setItem('medicare_water', String(waterCount));
  localStorage.setItem('medicare_vitals', JSON.stringify(vitalsLog));
}

// Escape HTML to prevent quote/syntax errors
function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Render Medicines & Stock
function renderMedicines() {
  const medicineList = document.getElementById('medicineList');
  const stockList = document.getElementById('stockList');
  if (!medicineList || !stockList) return;

  medicineList.innerHTML = '';
  stockList.innerHTML = '';

  const sorted = [...medicines].sort((a, b) => a.time.localeCompare(b.time));

  if (sorted.length === 0) {
    medicineList.innerHTML = `<p class="muted-text">No medicines added yet. Add your first reminder above.</p>`;
  }

  sorted.forEach((med) => {
    // Schedule Card
    const item = document.createElement('div');
    item.className = `med-item ${med.takenToday ? 'taken' : ''}`;
    item.innerHTML = `
      <div class="med-info">
        <h3>${escapeHTML(med.name)} <small>(${escapeHTML(med.dosage)})</small></h3>
        <p class="muted-text">${escapeHTML(med.notes)}</p>
        <div class="med-tags">
          <span class="tag tag-time">⏰ ${escapeHTML(med.time)} (${escapeHTML(med.slot)})</span>
          <span class="tag">🍽️ ${escapeHTML(med.meal)}</span>
        </div>
      </div>
      <div class="med-actions">
        <button type="button" class="btn btn-small ${med.takenToday ? 'btn-outline' : 'btn-success'}" data-action="toggle" data-id="${med.id}">
          ${med.takenToday ? '↩️ Undo' : '✅ Take'}
        </button>
        <button type="button" class="btn btn-small btn-danger" data-action="delete" data-id="${med.id}">🗑️</button>
      </div>
    `;
    medicineList.appendChild(item);

    // Stock Card
    const isLow = med.stock <= 5;
    const stockItem = document.createElement('div');
    stockItem.className = 'stock-item';
    stockItem.innerHTML = `
      <div>
        <strong>${escapeHTML(med.name)}</strong><br/>
        <span class="${isLow ? 'low-stock' : 'muted-text'}">
          ${med.stock} pills left ${isLow ? '(Low Stock!)' : ''}
        </span>
      </div>
      <button type="button" class="btn btn-small btn-outline" data-action="refill" data-id="${med.id}">+10 Refill</button>
    `;
    stockList.appendChild(stockItem);
  });

  // Update Progress Bar
  const total = medicines.length;
  const taken = medicines.filter((m) => m.takenToday).length;
  const percent = total === 0 ? 0 : Math.round((taken / total) * 100);

  document.getElementById('progressPercent').textContent = `${percent}%`;
  document.getElementById('progressBarFill').style.width = `${percent}%`;
  document.getElementById('progressSummary').textContent = `${taken} of ${total} doses taken today`;
}

// Event Delegation for Take, Delete & Refill Buttons
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;

  const action = btn.getAttribute('data-action');
  const id = Number(btn.getAttribute('data-id'));
  const med = medicines.find((m) => m.id === id);
  if (!med) return;

  if (action === 'toggle') {
    med.takenToday = !med.takenToday;
    if (med.takenToday && med.stock > 0) {
      med.stock -= 1;
    } else if (!med.takenToday) {
      med.stock += 1;
    }
  } else if (action === 'refill') {
    med.stock += 10;
  } else if (action === 'delete') {
    medicines = medicines.filter((m) => m.id !== id);
  }

  saveData();
  renderMedicines();
});

// Render Water Tracker
function renderWater() {
  const waterGlasses = document.getElementById('waterGlasses');
  const waterCountText = document.getElementById('waterCountText');
  if (!waterGlasses || !waterCountText) return;

  waterGlasses.innerHTML = '';
  for (let i = 1; i <= 8; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `glass-btn ${i <= waterCount ? 'filled' : ''}`;
    btn.textContent = i <= waterCount ? '🥤' : '🥛';
    btn.addEventListener('click', () => {
      waterCount = i === waterCount ? i - 1 : i;
      saveData();
      renderWater();
    });
    waterGlasses.appendChild(btn);
  }
  waterCountText.textContent = `${waterCount} / 8 Glasses`;
}

// Render Vitals
function renderVitals() {
  const vitalsHistory = document.getElementById('vitalsHistory');
  if (!vitalsHistory) return;

  vitalsHistory.innerHTML = '';
  vitalsLog.slice(0, 5).forEach((entry) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span><strong>BP:</strong> ${escapeHTML(entry.bp || '--')} | <strong>Sugar:</strong> ${escapeHTML(entry.sugar || '--')}</span>
      <small class="muted-text">${escapeHTML(entry.time)}</small>
    `;
    vitalsHistory.appendChild(li);
  });
}

// Trigger Alarm Modal
function triggerAlarm(med) {
  const alarmModal = document.getElementById('alarmModal');
  const alarmDetails = document.getElementById('alarmDetails');
  if (!alarmModal || !alarmDetails) return;

  activeAlarmMedId = med.id;
  alarmDetails.textContent = `${med.name} — ${med.dosage} (${med.meal})`;
  alarmModal.classList.remove('hidden');
  playBeepSound();
}

// Live Clock & Reminder Checker
function updateClock() {
  const now = new Date();
  const timeStr = now.toTimeString().slice(0, 8);
  const hhmm = now.toTimeString().slice(0, 5);

  const clockEl = document.getElementById('liveClock');
  const dateEl = document.getElementById('todayDate');
  if (clockEl) clockEl.textContent = timeStr;
  if (dateEl) dateEl.textContent = now.toDateString();

  medicines.forEach((med) => {
    const key = `${med.id}-${hhmm}`;
    if (med.time === hhmm && !med.takenToday && !triggeredMinutes.has(key)) {
      triggeredMinutes.add(key);
      triggerAlarm(med);
    }
  });
}

// Initialize Everything After DOM Loads
document.addEventListener('DOMContentLoaded', () => {
  // Add Medicine Form
  const medicineForm = document.getElementById('medicineForm');
  if (medicineForm) {
    medicineForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const newMed = {
        id: Date.now(),
        name: document.getElementById('medName').value.trim(),
        dosage: document.getElementById('medDosage').value.trim(),
        slot: document.getElementById('medSlot').value,
        time: document.getElementById('medTime').value,
        meal: document.getElementById('medMeal').value,
        stock: parseInt(document.getElementById('medStock').value, 10) || 10,
        notes: document.getElementById('medNotes').value.trim(),
        takenToday: false
      };

      medicines.push(newMed);
      saveData();
      renderMedicines();
      medicineForm.reset();
    });
  }

  // Reset Today Button
  const resetTodayBtn = document.getElementById('resetTodayBtn');
  if (resetTodayBtn) {
    resetTodayBtn.addEventListener('click', () => {
      medicines.forEach((m) => (m.takenToday = false));
      triggeredMinutes.clear();
      saveData();
      renderMedicines();
    });
  }

  // Reset Water Button
  const resetWaterBtn = document.getElementById('resetWaterBtn');
  if (resetWaterBtn) {
    resetWaterBtn.addEventListener('click', () => {
      waterCount = 0;
      saveData();
      renderWater();
    });
  }

  // Vitals Form
  const vitalsForm = document.getElementById('vitalsForm');
  if (vitalsForm) {
    vitalsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const bp = document.getElementById('bpInput').value.trim();
      const sugar = document.getElementById('sugarInput').value.trim();
      if (!bp && !sugar) return;

      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      vitalsLog.unshift({ bp, sugar, time: now });
      saveData();
      renderVitals();
      vitalsForm.reset();
    });
  }

  // Alarm Modal Buttons
  const alarmModal = document.getElementById('alarmModal');
  const alarmTakeBtn = document.getElementById('alarmTakeBtn');
  const alarmSnoozeBtn = document.getElementById('alarmSnoozeBtn');
  const testAlarmBtn = document.getElementById('testAlarmBtn');

  if (alarmTakeBtn) {
    alarmTakeBtn.addEventListener('click', () => {
      if (activeAlarmMedId) {
        const med = medicines.find((m) => m.id === activeAlarmMedId);
        if (med && !med.takenToday) {
          med.takenToday = true;
          if (med.stock > 0) med.stock -= 1;
          saveData();
          renderMedicines();
        }
      }
      if (alarmModal) alarmModal.classList.add('hidden');
    });
  }

  if (alarmSnoozeBtn) {
    alarmSnoozeBtn.addEventListener('click', () => {
      if (alarmModal) alarmModal.classList.add('hidden');
    });
  }

  if (testAlarmBtn) {
    testAlarmBtn.addEventListener('click', () => {
      const sample = medicines[0] || { id: null, name: 'Sample Vitamin', dosage: '1 Tablet', meal: 'After Meal' };
      triggerAlarm(sample);
    });
  }

  // Language Switcher
  const langToggleBtn = document.getElementById('langToggleBtn');
  if (langToggleBtn) {
    langToggleBtn.addEventListener('click', () => {
      currentLang = currentLang === 'en' ? 'hi' : 'en';
      document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (i18n[currentLang][key]) {
          el.textContent = i18n[currentLang][key];
        }
      });
    });
  }

  // Initial Render
  renderMedicines();
  renderWater();
  renderVitals();
  updateClock();
  setInterval(updateClock, 1000);
});