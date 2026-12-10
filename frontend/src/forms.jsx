import React, { useState } from 'react';

export function Field({ label, name, value, type = 'text', options, ...props }) {
  return <label className="field">{label}
    {options ? <select name={name} aria-label={label} defaultValue={value ?? ''} {...props}>{options.map(option => {
      const [id, text] = Array.isArray(option) ? option : [option, option];
      return <option key={id} value={id}>{text}</option>;
    })}</select> : type === 'textarea' ? <textarea name={name} aria-label={label} defaultValue={value ?? ''} {...props} />
      : <input name={name} type={type} defaultValue={type === 'checkbox' ? undefined : value ?? ''} defaultChecked={type === 'checkbox' ? Boolean(value) : undefined} {...props} />}
  </label>;
}

export function Form({ children, submit, label = 'Save changes' }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <form className="form" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try { await submit(event.currentTarget); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }}>
    {children}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-actions"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : label}</button></div>
  </form>;
}
