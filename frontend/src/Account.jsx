import React, { useEffect, useState } from 'react';
import { Brand } from './Home';
import { api, values } from './api';
import { Field, Form } from './forms';

const mumbaiTimezone = 'Asia/Kolkata';
const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const localTimezone = detectedTimezone === 'Asia/Calcutta' ? mumbaiTimezone : detectedTimezone || 'UTC';
const timezoneOptions = [
  [mumbaiTimezone, 'Mumbai, India (UTC+05:30)'],
  ...[...new Set(['UTC', localTimezone, ...(Intl.supportedValuesOf?.('timeZone') ?? [])])]
    .filter(zone => zone !== mumbaiTimezone && zone !== 'Asia/Calcutta')
    .map(zone => [zone, zone.replaceAll('_', ' ')]),
];

export default function Account({ mode }) {
  const [checkingSession, setCheckingSession] = useState(mode === 'login');
  const [googleIdentity, setGoogleIdentity] = useState(null);
  const [notice, setNotice] = useState('');
  const [googleError, setGoogleError] = useState('');
  const register = mode === 'register';
  const invite = mode === 'invite';
  const forgot = mode === 'forgot-password';
  const reset = mode === 'reset-password';
  const search = new URLSearchParams(location.search);
  const google = search.get('google');
  const googleSetup = register && google === 'verified';
  const resetToken = new URLSearchParams(location.hash.slice(1)).get('token');
  useEffect(() => {
    if (mode !== 'login') return;
    let current = true;
    api('/session').then(() => {
      if (current) location.replace('/workspace');
    }).catch(() => {
      if (current) setCheckingSession(false);
    });
    return () => { current = false; };
  }, [mode]);
  useEffect(() => {
    if (!googleSetup) return;
    let current = true;
    api('/google/registration').then(data => {
      if (current) setGoogleIdentity(data);
    }).catch(error => { if (current) setGoogleError(error.message); });
    return () => { current = false; };
  }, [googleSetup]);

  const title = register ? 'Create your account' : invite ? 'Join your clinic' : forgot ? 'Forgot password'
    : reset ? 'Set a new password' : 'Log in to DentoBee';
  const googleMessage = {
    existing: 'This email already has a DentoBee account. Sign in with your password or reset it below.',
    failed: 'Google sign-in could not be completed. Please try again.',
    unavailable: 'Google sign-in is currently unavailable.',
  }[google];
  if (checkingSession) return <main className="site-width"><p role="status">Checking your session…</p></main>;
  return <main className="auth-layout">
    <section className="auth-main">
      <Brand />
      <div className="auth-content">
        <a href="/" className="back-link">← Back to home</a>
        <h1>{title}</h1>
        {(googleError || googleMessage) && <p className="error" role="alert">{googleError || googleMessage}</p>}
        {mode === 'login' && search.get('reset') === 'done' && <p role="status">Password updated. Sign in with your new password.</p>}
        {forgot ? <>
          <p>Enter the email you use to sign in. Reset links expire after 30 minutes.</p>
          {notice ? <p role="status">{notice}</p> : <Form label="Send reset link" submit={async form => {
            const result = await api('/auth/password/forgot', 'POST', values(form));
            setNotice(result.message);
          }}><Field label="Work email" name="email" type="email" autoComplete="email" required /></Form>}
          <a className="text-link" href="/login">Back to log in</a>
        </> : reset ? <>
          {resetToken ? <Form label="Save new password" submit={async form => {
            const { password, confirmPassword } = values(form);
            if (password !== confirmPassword) throw new Error('The passwords must match.');
            await api('/auth/password/reset', 'POST', { token: resetToken, password });
            location.replace('/login?reset=done');
          }}>
            <Field label="New password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
            <Field label="Confirm new password" name="confirmPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
            <small>Use at least 12 characters.</small>
          </Form> : <p role="alert">Open the reset link from your email to continue.</p>}
          <a className="text-link" href="/forgot-password">Request a new link</a>
        </> : <>
          <p>{register ? 'Create an owner account and set up your clinic.' : invite ? 'Use this invitation to join your clinic staff.' : 'Access your clinic’s workspace.'}</p>
          {googleSetup && !googleIdentity && !googleError && <p role="status">Checking your Google account…</p>}
          {googleSetup && googleError && <a className="text-link" href="/register">Back to registration</a>}
          {(!googleSetup || googleIdentity) && <Form label={register ? 'Create workspace' : invite ? 'Accept invitation' : 'Log in'} submit={async form => {
            const data = values(form);
            if (invite) data.token = search.get('token');
            const endpoint = googleSetup ? '/google/registration' : invite ? '/invite/accept' : '/' + mode;
            await api(endpoint, 'POST', data);
            location.assign('/workspace');
          }}>
            {register && <>
              <Field label="Your name" name="name" value={googleIdentity?.name} autoComplete="name" required />
              <Field label="Clinic name" name="clinic" autoComplete="organization" required />
              <Field label="Clinic timezone" name="timezone" value={localTimezone} options={timezoneOptions} required />
            </>}
            {googleSetup ? <p>Google account <strong>{googleIdentity.email}</strong></p> : <>
              {!invite && <Field label="Work email" name="email" type="email" autoComplete="email" required />}
              <Field label="Password" name="password" type="password" minLength={register || invite ? 12 : undefined} maxLength={128} autoComplete={register || invite ? 'new-password' : 'current-password'} required />
              {(register || invite) && <small>Use at least 12 characters.</small>}
              {mode === 'login' && <a className="text-link" href="/forgot-password">Forgot password?</a>}
            </>}
          </Form>}
          {!invite && <p>{register ? 'Already have an account?' : 'New to DentoBee?'} <a className="text-link" href={register ? '/login' : '/register'}>{register ? 'Log in' : 'Register'}</a></p>}
          {register && <p className="muted">Joining an existing clinic? Use the invitation sent by your clinic owner.</p>}
        </>}
      </div>
    </section>
    <div className="auth-photo"><img src="/images/clinic-hero.jpg" alt="" /></div>
  </main>;
}
