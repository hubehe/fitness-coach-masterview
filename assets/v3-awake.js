// Blokada wygaszania należy do przeglądarki. Pokazujemy jej rzeczywisty stan, a nie samo życzenie.
export function createAwake({ wakeLock, isVisible, changed }) {
  let wanted = false, lock = null, note = '', run = 0;

  async function request() {
    const current = ++run;
    note = 'pending';
    changed();
    let granted = null;
    try { granted = await wakeLock.request('screen'); } catch { /* odmowa jest zwykłym wynikiem */ }
    // Spóźniona zgoda po wyłączeniu nie może zostawić włączonego ekranu.
    if (current !== run) return void granted?.release().catch(() => {});
    if (!granted || granted.released) {
      // Odmowa przy zasłoniętej stronie jest normalna. Ponowimy po powrocie.
      if (isVisible()) wanted = false;
      note = wanted ? 'waiting' : 'denied';
      return changed();
    }
    lock = granted;
    note = '';
    lock.addEventListener('release', () => {
      if (lock !== granted) return;
      lock = null;
      // Przeglądarka zwalnia blokadę przy wyjściu z aplikacji. Zwolnienie na widoku to decyzja telefonu.
      if (isVisible()) wanted = false;
      note = wanted ? 'waiting' : 'lost';
      changed();
    });
    changed();
  }

  function off() {
    if (!wanted && !lock && !note) return;
    const held = lock;
    run++;
    wanted = false; lock = null; note = '';
    held?.release().catch(() => {});
    changed();
  }

  return {
    supported: typeof wakeLock?.request === 'function',
    toggle() {
      if (wanted) return off();
      wanted = true;
      void request();
    },
    off,
    returned() { if (wanted && !lock && note === 'waiting' && isVisible()) void request(); },
    get state() { return { active: lock !== null, note }; },
  };
}

const notes = {
  pending: 'Włączanie…',
  waiting: 'Wstrzymane do powrotu na tę stronę.',
  denied: 'Urządzenie nie pozwoliło na włączenie. Częstą przyczyną jest oszczędzanie baterii.',
  lost: 'Urządzenie wyłączyło tę funkcję. Możesz włączyć ją ponownie.',
};

export const awakeText = ({ active, note }) => active ? 'Włączone do wyjścia z treningu.' : notes[note] ?? 'Wyłączone.';
