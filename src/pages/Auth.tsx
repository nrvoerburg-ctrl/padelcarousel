import { useState, type FormEvent } from 'react';
import { errorText, supabase } from '../lib/supabase';
import { APP_NAME, DONATION, PHOTOS, SPIRIT, TAGLINE } from '../lib/brand';
import { emptyForm, ProfileFields, validateForm, type ProfileForm } from './ProfileFields';
import { normalizePhone } from '../logic/profile';

type Mode = 'login' | 'signup' | 'forgot';

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profile, setProfile] = useState<ProfileForm>(emptyForm());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      if (mode === 'signup') {
        if (name.trim().length < 2) throw new Error('Vul je naam in.');
        const problem = validateForm(profile);
        if (problem) throw new Error(problem);
      }
      setBusy(true);
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              name: name.trim(),
              phone: normalizePhone(profile.phone),
              member: String(profile.member),
              level: String(profile.level),
              note: profile.note.trim(),
            },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (!data.session) setInfo('Account aangemaakt. Check je mail om je account te bevestigen.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setInfo('Als dit adres bij ons bekend is, ontvang je een mail met een link om je wachtwoord te wijzigen.');
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="hero-photo" style={{ backgroundImage: `url(${PHOTOS.hero})` }}>
        <div className="hero-inner">
          <div className="eyebrow">
            <span className="ball" aria-hidden /> Toernooimiddagen
          </div>
          <h1>{APP_NAME}</h1>
          <p>{TAGLINE}</p>
          <p className="spirit">{SPIRIT}</p>
        </div>
      </section>

      <div className="page narrow auth-body">
        {mode !== 'forgot' && (
          <div className="segmented">
            <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')} type="button">
              Inloggen
            </button>
            <button className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')} type="button">
              Account maken
            </button>
          </div>
        )}

        <form className="card form" onSubmit={submit}>
          {mode === 'forgot' && <h2>Wachtwoord vergeten</h2>}
          {mode === 'signup' && (
            <label>
              Naam
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Voornaam + eerste letter achternaam"
                autoComplete="name"
                maxLength={40}
                required
              />
              <small className="muted">Zo zien anderen je in het schema, bijv. “Sanne V”.</small>
            </label>
          )}
          <label>
            E-mailadres
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          {mode !== 'forgot' && (
            <label>
              Wachtwoord
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={6}
                required
              />
            </label>
          )}
          {mode === 'signup' && <ProfileFields value={profile} onChange={setProfile} />}
          {error && <div className="alert error">{error}</div>}
          {info && <div className="alert ok">{info}</div>}
          <button className="btn primary block" disabled={busy}>
            {busy ? 'Even geduld…' : mode === 'login' ? 'Inloggen' : mode === 'signup' ? 'Account maken' : 'Stuur link'}
          </button>
          {mode === 'login' && (
            <button type="button" className="link" onClick={() => setMode('forgot')}>
              Wachtwoord vergeten?
            </button>
          )}
          {mode === 'forgot' && (
            <button type="button" className="link" onClick={() => setMode('login')}>
              Terug naar inloggen
            </button>
          )}
        </form>
        <p className="center muted small donation">{DONATION}</p>
      </div>
    </div>
  );
}

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(errorText(error));
    else onDone();
  }

  return (
    <div className="page narrow">
      <form className="card form" onSubmit={submit}>
        <h2>Nieuw wachtwoord</h2>
        <label>
          Nieuw wachtwoord
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
        </label>
        {error && <div className="alert error">{error}</div>}
        <button className="btn primary block" disabled={busy}>
          Opslaan
        </button>
      </form>
    </div>
  );
}
