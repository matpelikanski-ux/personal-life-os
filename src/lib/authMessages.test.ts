import { describe, expect, it } from 'vitest';
import { authErrorFromHash, polishAuthError } from './authMessages';

describe('authErrorFromHash', () => {
  it('rozpoznaje wygasły link z maila', () => {
    const m = authErrorFromHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    expect(m?.text).toContain('wygasł');
    expect(m?.resend).toBe(true);
  });
  it('pokazuje opis innego błędu', () => {
    expect(authErrorFromHash('#error=server_error&error_description=Boom')?.text).toContain('Boom');
  });
  it('ignoruje zwykły adres i tokeny sesji', () => {
    expect(authErrorFromHash('')).toBeNull();
    expect(authErrorFromHash('#access_token=x&type=signup')).toBeNull();
  });
});

describe('polishAuthError', () => {
  it('tłumaczy znane komunikaty i proponuje ponowny link, gdy ma to sens', () => {
    expect(polishAuthError('Invalid login credentials').text).toBe('Nieprawidłowy e-mail lub hasło.');
    expect(polishAuthError('Email not confirmed').resend).toBe(true);
    expect(polishAuthError('email rate limit exceeded').text).toContain('Za dużo');
    expect(polishAuthError('User already registered').resend).toBe(true);
    expect(polishAuthError('Inny błąd').text).toBe('Inny błąd');
  });
});
