// Co pokazuje okno konta i jak nazwać wynik logowania lub zmiany hasła.
export const minPassword = 10;

export function accountView({ phase, signedIn, expired, data }) {
  if (signedIn) {
    return {
      view: 'account', title: 'Twoje konto',
      status: phase === 'error' ? 'Zalogowano, ale danych nie udało się pobrać.' : data ? 'Zalogowano. Widzisz swoje prywatne dane.' : 'Zalogowano. Trwa pobieranie danych.',
    };
  }
  if (phase === 'demo') return { view: 'signIn', title: 'Zaloguj się', status: 'Przeglądasz demo z przykładowymi danymi. Swoje wyniki zobaczysz po zalogowaniu.' };
  if (expired) return { view: 'signIn', title: 'Zaloguj się ponownie', status: 'Sesja wygasła, dlatego dane są ukryte.' };
  if (phase === 'authError') return { view: 'signIn', title: 'Zaloguj się ponownie', status: 'Nie udało się potwierdzić sesji, dlatego dane są ukryte.' };
  return { view: 'signIn', title: 'Zaloguj się', status: 'Brak aktywnej sesji. Bez logowania zobaczysz tylko demo z przykładowymi danymi.' };
}

const offline = error => error instanceof TypeError || error?.name === 'AuthRetryableFetchError' || error?.status === 0;
const tooMany = error => error?.status === 429;

export function signInFailure(error, method) {
  if (offline(error)) return 'Brak połączenia z serwerem logowania. Sprawdź internet i spróbuj ponownie.';
  if (tooMany(error)) return 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.';
  if (method === 'send') return 'Nie wysłano wiadomości. Sprawdź adres i spróbuj ponownie.';
  if (method === 'code') return 'Kod jest nieprawidłowy lub wygasł.';
  return error?.code === 'invalid_credentials' ? 'Nieprawidłowy adres lub hasło.' : 'Nie udało się zalogować. Sprawdź adres i hasło.';
}

export function passwordProblem(password, repeated) {
  if (password.length < minPassword) return `Nowe hasło musi mieć co najmniej ${minPassword} znaków.`;
  return password === repeated ? '' : 'Wpisane hasła różnią się od siebie.';
}

export function passwordFailure(error) {
  // Przy zerwanym połączeniu serwer mógł już przyjąć zmianę, więc nie zgadujemy wyniku.
  if (offline(error)) return 'Brak połączenia. Nie wiadomo, czy hasło zostało zmienione. Sprawdź internet i spróbuj ponownie.';
  if (tooMany(error)) return 'Hasło bez zmian. Zbyt wiele prób, odczekaj chwilę.';
  return {
    same_password: 'Hasło bez zmian. Nowe hasło musi różnić się od obecnego.',
    weak_password: 'Hasło bez zmian. Nowe hasło jest zbyt słabe, użyj dłuższego lub mniej typowego.',
    reauthentication_needed: 'Hasło bez zmian. Wyloguj się, zaloguj ponownie i powtórz zmianę.',
  }[error?.code] ?? 'Hasło bez zmian. Nie udało się go zapisać, spróbuj ponownie.';
}
