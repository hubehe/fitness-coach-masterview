// Uruchamia aplikację. Zewnętrzna biblioteka wczytuje się przed pierwszą linią v3.js,
// więc tylko ten plik, bez własnych importów, może pokazać, że start się nie udał.
export const slowAfter = 12000;
export const offlineText = 'Urządzenie nie ma połączenia z internetem. Połącz się z siecią i spróbuj ponownie.';

// stage: 'load' to niewczytana część aplikacji, 'init' to błąd już po jej wczytaniu.
export function startProblem(stage, online = true) {
  if (!online) return { title: 'Brak połączenia z internetem.', text: offlineText };
  return {
    title: 'Nie udało się uruchomić aplikacji.',
    text: stage === 'load'
      ? 'Nie wczytała się jedna z jej części. Sprawdź połączenie i spróbuj ponownie. To nie jest błąd logowania ani Twoich danych.'
      : 'Wystąpił błąd podczas startu. Spróbuj ponownie. To nie oznacza utraty danych.',
  };
}

// v3.js zgłasza tu koniec uruchamiania albo błąd, który je przerwał.
let settle;
const ended = new Promise((resolve, reject) => { settle = { resolve, reject }; });
export const startEnded = error => error === undefined ? settle.resolve() : settle.reject(error);

export async function launch(load, { failed, slow, started = ended, wait = slowAfter }) {
  const timer = setTimeout(slow, wait);
  let stage = 'load';
  try {
    await load();
    stage = 'init';
    await started;
  } catch (error) {
    console.error(error);
    failed(stage);
  } finally {
    clearTimeout(timer);
  }
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  // Nieudany moduł zostaje w pamięci strony, dlatego ponowienie wczytuje ją od nowa pod tym samym adresem.
  const failure = () => $('startFailure').content.cloneNode(true);
  void launch(() => import('./v3.js'), {
    failed(stage) {
      const { title, text } = startProblem(stage, navigator.onLine !== false), message = failure();
      message.querySelector('h1').textContent = title;
      message.querySelector('p').textContent = text;
      $('view').replaceChildren(message);
      $('view').setAttribute('aria-busy', 'false');
      $('status').className = 'status';
      $('status').textContent = 'Aplikacja nie działa';
    },
    // Aplikacja nadal się uruchamia. Gdy ruszy, sama zastąpi tę podpowiedź.
    slow() {
      const entry = $('view').querySelector('.entry');
      if (!entry || $('view').getAttribute('aria-busy') !== 'true') return;
      const text = document.createElement('p');
      text.setAttribute('role', 'status');
      text.textContent = navigator.onLine === false ? offlineText : 'Trwa to dłużej niż zwykle. Możesz poczekać albo spróbować ponownie.';
      entry.append(text, failure().querySelector('.actions'));
    },
  });
}
