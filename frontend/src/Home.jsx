import React, { useEffect, useState } from 'react';
import { api } from './api';

export function Brand() {
  return <a className="wordmark" href="/" aria-label="DentoBee home"><span className="mark"><img src="/images/dentobee.jpeg" alt="" /></span>Dento<span>Bee</span></a>;
}

const features = [
  { id: 'patients', label: 'Patient management', title: 'A clearer picture of every patient', image: 'patient-reception.jpg', alt: 'Receptionist welcoming a patient at a dental clinic', text: 'Register new patients, find existing records by name or phone, and keep contact details, health history, and consent together.', points: ['Quick patient registration', 'Duplicate record warnings', 'Structured history and consent'] },
  { id: 'scheduling', label: 'Scheduling', title: 'Keep the day on schedule', text: 'Book, reschedule, and check in patients from one workspace. See when doctors and chairs are available and keep a waitlist for open slots.', points: ['Day, week, and month views', 'Doctor and chair conflict checks', 'Walk-ins and waitlist'] },
  { id: 'team', label: 'Clinic setup and staff', title: 'Give your team the access they need', image: 'dental-team.jpg', alt: 'Two dental clinicians reviewing their schedule on a tablet', text: 'Set up working hours and booking defaults, invite staff, and give each team member the right permissions for their role.', points: ['Clinic profile and working hours', 'Staff invitations and roles', 'Clinician availability'] },
  { id: 'dashboard', label: 'Dashboard', title: 'See how the clinic day is going', text: 'Review today’s appointments, upcoming bookings, new patients, and clinician workload from the records your team updates throughout the day.', points: ['Today’s schedule and upcoming visits', 'Appointment status breakdown', 'Patient and workload trends'] },
];

function FeaturePreview({ type }) {
  return <div className="preview" aria-hidden="true">
    <div className="preview-top"><span className="preview-icon">{type === 'scheduling' ? '▦' : '▤'}</span><div><b>{type === 'scheduling' ? 'Clinic schedule' : 'Clinic overview'}</b><small>Example workspace</small></div></div>
    {type === 'scheduling' ? <div className="preview-rows">
      {['New patient consultation', 'Routine cleaning', 'Follow-up visit'].map((label, i) => <div key={label}><small>{['09:00', '10:30', '13:00'][i]}</small><span>{label}</span><em>{['Confirmed', 'Checked in', 'Requested'][i]}</em></div>)}
    </div> : <div className="preview-tiles"><div><small>Appointments</small><strong>12</strong></div><div><small>New patients</small><strong>4</strong></div><div><small>Completed</small><strong>8</strong></div></div>}
  </div>;
}

export default function Home() {
  const [account, setAccount] = useState(undefined);
  useEffect(() => {
    let current = true;
    api('/session').then(session => {
      if (current) setAccount(session);
    }).catch(() => {
      if (current) setAccount(null);
    });
    return () => { current = false; };
  }, []);
  const accountLink = account ? '/workspace?view=profile' : '/login';
  const initials = account?.name.trim().split(/\s+/).filter(Boolean)
    .filter((_, index, names) => index === 0 || index === names.length - 1)
    .map(name => Array.from(name)[0]).join('').toLocaleUpperCase();
  return <>
    <header className="site-header"><div className="site-width nav-wrap">
      <Brand />
      <nav aria-label="Main"><a href="#patients">Patients</a><a href="#scheduling">Scheduling</a><a href="#team">Clinic teams</a><a href="#dashboard">Dashboard</a></nav>
      <div className="actions">
        {account && <a className="header-account" href={accountLink} aria-label={'Open profile for ' + account.name}>
          <span className="account-initials" aria-hidden="true">{initials}</span>
          <span className="account-identity"><strong>{account.name}</strong><small>{account.role === 'owner' ? 'Clinic owner' : account.role}</small></span>
          <span className="account-chevron" aria-hidden="true">›</span>
        </a>}
        {account === null && <a className="text-link" href={accountLink}>Log in</a>}
        <a className="button primary nav-cta" href={account ? '/workspace' : '/register'}>{account ? 'Dashboard' : 'Set up clinic'} <span>↗</span></a>
      </div>
    </div></header>
    <main id="main">
      <section className="hero site-width">
        <div className="hero-copy">
          <p className="eyebrow"><span /> Dental practice management</p>
          <h1>Your dental clinic, <em>in sync.</em></h1>
          <p className="intro">One workspace for patient records, scheduling, and the team behind every appointment.</p>
          <div className="actions"><a className="button primary" href="/register">Set up your clinic <span>↗</span></a><a className="button secondary" href="#patients">Explore features <span>↓</span></a></div>
        </div>
        <div className="hero-media"><img src="/images/clinic-hero.jpg" alt="Dental clinicians talking beside a chair in a bright clinic" fetchPriority="high" /><div className="image-caption"><span className="caption-icon">✓</span><div><b>From reception to chairside</b><small>Patient care starts with an organized clinic.</small></div></div></div>
      </section>
      <div className="feature-nav"><div className="site-width">{features.map((feature, index) => <a href={'#' + feature.id} key={feature.id}><span aria-hidden="true">{['◎','▦','◈','▤'][index]}</span>{feature.label}<span className="arrow" aria-hidden="true">↗</span></a>)}</div></div>
      <section className="site-width features" aria-label="DentoBee features">
        {features.map(feature => <article className="feature" id={feature.id} key={feature.id}>
          <div className="feature-copy"><p className="eyebrow">{feature.label}</p><h2>{feature.title}</h2><p>{feature.text}</p><ul>{feature.points.map(point => <li key={point}>{point}</li>)}</ul></div>
          {feature.image ? <img src={'/images/' + feature.image} alt={feature.alt} loading="lazy" /> : <div className="feature-visual"><FeaturePreview type={feature.id} /></div>}
        </article>)}
      </section>
      <section className="cta site-width"><div><h2>Bring your clinic together.</h2><p>Create a workspace for your practice and invite your team.</p></div><a className="button primary" href="/register">Set up your clinic <span>↗</span></a></section>
    </main>
    <footer className="site-width footer"><Brand /><span>Dental practice management</span>
      {account !== undefined && <a href={accountLink}>{account ? account.name : 'Workspace login'} ↗</a>}
    </footer>
  </>;
}
