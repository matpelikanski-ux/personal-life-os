export type AuthMsg = { kind: 'error' | 'info'; text: string; resend?: boolean };

/** Błąd przekazany przez Supabase w adresie po kliknięciu linku z maila (np. wygasły link). */
export function authErrorFromHash(hash: string): AuthMsg | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const code = params.get('error_code');
  if (!code && !params.get('error')) return null;
  return code === 'otp_expired'
    ? { kind: 'error', text: 'Link z maila wygasł albo został już użyty. Wpisz e-mail i wyślij nowy link.', resend: true }
    : { kind: 'error', text: `Nie udało się potwierdzić konta (${params.get('error_description') ?? code ?? params.get('error')}).`, resend: true };
}

/** Komunikaty Supabase Auth po polsku; resend = pokaż przycisk „Wyślij link ponownie”. */
export function polishAuthError(message: string): AuthMsg {
  if (message === 'Invalid login credentials') return { kind: 'error', text: 'Nieprawidłowy e-mail lub hasło.' };
  if (message === 'Email not confirmed')
    return { kind: 'error', text: 'Konto nie jest jeszcze potwierdzone. Kliknij link z maila albo wyślij go ponownie.', resend: true };
  if (/rate limit/i.test(message)) return { kind: 'error', text: 'Za dużo maili w krótkim czasie. Spróbuj ponownie za godzinę.' };
  if (/already registered/i.test(message))
    return { kind: 'error', text: 'To konto już istnieje. Zaloguj się albo wyślij ponownie link potwierdzający.', resend: true };
  return { kind: 'error', text: message };
}
