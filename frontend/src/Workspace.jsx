import React, { useEffect, useRef, useState } from 'react';
import { Brand } from './Home';
import { api, parseJson, setClinicScope, values } from './api';
import { Field, Form } from './forms';

const statuses = ['Requested', 'Confirmed', 'Checked in', 'In progress', 'Completed', 'Cancelled', 'No-show'];
const staffRoles = [['dentist','Doctor / Dentist'], ['receptionist','Receptionist'], ['assistant','Dental assistant'], ['auditor','Auditor (read-only)']];
const roleLabel = role => staffRoles.find(([code]) => code === role)?.[1] || (role === 'owner' ? 'Owner' : role);
const dateIn = (date, timezone) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type).value;
  return [get('year'), get('month'), get('day')].join('-');
};
const shift = (day, days) => {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const timestamp = (date, timezone) => new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
function localDateTime(date, timezone) {
  const time = new Date(date);
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(time);
  return dateIn(time, timezone) + 'T' + clock;
}

function useData(path) {
  const [state, setState] = useState({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    if (path) api(path).then(data => {
      if (current) setState({ data, path });
    }).catch(error => {
      if (current) setState({ error, path });
    });
    return () => { current = false; };
  }, [path, version]);
  return { ...(state.path === path ? state : {}), refresh: () => setVersion(value => value + 1) };
}

function Result({ result, children }) {
  if (result.error) return <p role="alert" className="error">{result.error.message}</p>;
  if (result.data === undefined) return <p role="status">Loading…</p>;
  return children(result.data);
}

function Table({ columns, rows, empty = 'No records to display.' }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return <div className="table-wrap"><table><thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map(([id, ...row]) => <tr key={id}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

function Panel({ title, children }) {
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}

function clinicianOptions(team, selected) {
  return team.filter(member => ['owner', 'dentist'].includes(member.role) && (member.active || member.id === selected))
    .map(member => [member.id, member.name]);
}

function DoctorField({ team, name = 'doctor', value, required }) {
  return <Field name={name} label="Clinician" value={value} required={required}
    options={[[ '', required ? 'Choose a clinician' : 'All clinicians' ], ...clinicianOptions(team, value)]} />;
}

const dashboardCount = new Intl.NumberFormat();
const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const weekdayIndex = date => (new Date(date + 'T12:00Z').getUTCDay() + 6) % 7;
function branchDay(settings, date) {
  if (settings.holidays?.includes(date)) return null;
  const weekday = weekdays[weekdayIndex(date)];
  if (settings.weeklyHours) return settings.weeklyHours[weekday.toUpperCase()];
  const days = (settings.days || '').split(',').map(day => day.trim().toLowerCase()).filter(Boolean);
  if (days.length && !days.includes(weekday.toLowerCase())) return null;
  return { open: settings.open, close: settings.close };
}
function branchLabel({ clinic, organization }) {
  if (!organization || clinic === organization) return '';
  const prefix = organization + ' - ';
  return clinic.startsWith(prefix) ? clinic.slice(prefix.length) : clinic;
}

const dashboardDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const statusColors = {
  Requested: '#8596b2', Confirmed: '#0baf89', 'Checked in': '#56a9ee',
  'In progress': '#7754dc', Completed: '#1463ef', Cancelled: '#ea8c32', 'No-show': '#e46b91',
};

function DashboardPanel({ title, icon, onDetails, action, children }) {
  return <section className="dashboard-card">
    <header className="dashboard-card-heading"><h2><span aria-hidden="true">{icon}</span>{title}</h2>
      {action || (onDetails && <button type="button" className="link-button dashboard-link" aria-label={'View ' + title.toLowerCase()}
        aria-haspopup="dialog" onClick={onDetails}>Details <span aria-hidden="true">→</span></button>)}
    </header>
    {children}
  </section>;
}

function DashboardKpi({ label, value, note, icon, tone, onClick }) {
  return <button type="button" className={'dashboard-kpi ' + tone} aria-label={'View ' + label.toLowerCase()}
    aria-haspopup="dialog" onClick={onClick}>
    <span className="dashboard-kpi-icon" aria-hidden="true">{icon}</span>
    <span><span className="dashboard-kpi-label">{label}</span><strong>{dashboardCount.format(value)}</strong><small>{note}</small></span>
    <span className="dashboard-kpi-arrow" aria-hidden="true">↗</span>
  </button>;
}

function LineChart({ counts }) {
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    function draw() {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      element.width = width * ratio;
      element.height = height * ratio;
      const context = element.getContext('2d');
      context.scale(ratio, ratio);
      const baseline = height - 10;
      const top = 12;
      const left = 33;
      const right = width - 8;
      const step = Math.max(1, Math.ceil(Math.max(...counts) / 4));
      const ceiling = step * 4;
      for (let tick = 0; tick <= 4; tick++) {
        const y = baseline - (baseline - top) * tick / 4;
        context.strokeStyle = '#e8eef7';
        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(right, y);
        context.stroke();
        context.font = '11px system-ui';
        context.fillStyle = '#50617d';
        context.textAlign = 'right';
        context.textBaseline = 'middle';
        context.fillText(String(step * tick), left - 6, y);
      }
      const points = counts.map((count, index) => [
        counts.length === 1 ? (left + right) / 2 : left + (right - left) * index / (counts.length - 1),
        baseline - (baseline - top) * count / ceiling,
      ]);
      context.beginPath();
      points.forEach(([x, y], index) => index === 0 ? context.moveTo(x, y) : context.lineTo(x, y));
      const gradient = context.createLinearGradient(0, top, 0, baseline);
      gradient.addColorStop(0, '#1463ef38');
      gradient.addColorStop(1, '#1463ef04');
      context.lineTo(points.at(-1)[0], baseline);
      context.lineTo(points[0][0], baseline);
      context.fillStyle = gradient;
      context.fill();
      context.beginPath();
      points.forEach(([x, y], index) => index === 0 ? context.moveTo(x, y) : context.lineTo(x, y));
      context.strokeStyle = '#1463ef';
      context.lineWidth = 2.25;
      context.lineJoin = 'round';
      context.stroke();
      if (points.length <= 31) {
        for (const [x, y] of points) {
          context.beginPath();
          context.arc(x, y, 2.5, 0, Math.PI * 2);
          context.fillStyle = '#fff';
          context.fill();
          context.lineWidth = 1.5;
          context.stroke();
        }
      }
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [counts]);
  return <canvas className="dashboard-chart" ref={canvas} aria-hidden="true" />;
}

function AppointmentTrend({ rows, from, to, timezone }) {
  const countByDate = new Map();
  rows.forEach(row => {
    const date = dateIn(new Date(row.starts_at), timezone);
    countByDate.set(date, (countByDate.get(date) || 0) + 1);
  });
  const days = Array.from({ length: (Date.parse(to) - Date.parse(from)) / 86400000 + 1 }, (_, index) => shift(from, index));
  const counts = days.map(day => countByDate.get(day) || 0);
  const labels = days.filter((_, index) => index === 0 || index === days.length - 1 || index === Math.floor(days.length / 2));
  return <>
    <p className="dashboard-caption">{dashboardCount.format(rows.length)} appointments in the selected period</p>
    <LineChart counts={counts} />
    <div className="dashboard-chart-labels" aria-hidden="true">{labels.map(day => <span key={day}>{dashboardDate.format(new Date(day))}</span>)}</div>
    <details className="dashboard-chart-data"><summary>View daily counts</summary>
      <Table columns={['Date','Appointments']} rows={days.map((day, index) => [day, dashboardDate.format(new Date(day)), counts[index]])} />
    </details>
  </>;
}

function AppointmentStatus({ statuses }) {
  const total = statuses.reduce((sum, item) => sum + item.count, 0);
  let offset = 0;
  const items = statuses.map(item => {
    const start = offset;
    const share = item.count / total * 100;
    offset += share;
    return { ...item, share, start, color: statusColors[item.status] };
  });
  const segments = items.map(item => item.color + ' ' + item.start + '% ' + (item.start + item.share) + '%');
  return <div className="dashboard-status">
    <div className="dashboard-donut" style={{ background: total ? 'conic-gradient(' + segments.join(',') + ')' : '#eaf0fa' }}>
      <div><strong>{dashboardCount.format(total)}</strong><small>Total</small></div>
    </div>
    {total > 0 ? <ul className="dashboard-legend">{items.map(item => <li key={item.status}>
      <span className="dashboard-dot" style={{ background: item.color }} />{item.status}
      <strong>{Math.round(item.share)}%</strong>
    </li>)}</ul> : <p className="dashboard-caption">No appointments in this period.</p>}
  </div>;
}

function upcomingAppointments(rows) {
  const now = Date.now();
  return rows.filter(item => Date.parse(item.starts_at) >= now && !['Cancelled','No-show','Completed'].includes(item.status));
}

function UpcomingAppointments({ rows, today, timezone }) {
  const upcoming = rows.slice(0,4);
  if (!upcoming.length) return <p className="dashboard-caption">No upcoming appointments.</p>;
  return <ul className="dashboard-appointments">{upcoming.map(item => {
    const date = dateIn(new Date(item.starts_at), timezone);
    return <li key={item.id}>
      <span className="dashboard-initial" aria-hidden="true">{item.patient.slice(0,1).toUpperCase()}</span>
      <div><small>{localDateTime(item.starts_at, timezone).slice(11)} · {date === today ? 'Today' : dashboardDate.format(new Date(date))}</small>
        <strong>{item.patient}</strong></div>
      <span className="dashboard-tag" title={item.reason}>{item.reason}</span>
    </li>;
  })}</ul>;
}

function DashboardPatientList() {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const result = useData('/patients?' + new URLSearchParams({ q: query, status: 'active', page }));
  return <>
    <label className="field">Search active patients<input type="search" value={query} onChange={event => {
      setQuery(event.target.value);
      setPage(0);
    }} placeholder="Name, phone, or patient number" /></label>
    <Result result={result}>{rows => <>
      <Table columns={['Patient number','Name','Phone']} rows={rows.map(row => [row.id,row.number,row.name,row.phone])}
        empty="No active patients match your search." />
      {(page > 0 || rows.length === 25) && <div className="filter-actions">
        <button type="button" className="button secondary compact" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button type="button" className="button secondary compact" disabled={rows.length < 25} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </>}</Result>
  </>;
}

function DashboardDetails({ title, onClose, compact, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog className={compact ? 'profile-dialog dashboard-range-dialog' : 'profile-dialog dashboard-details-dialog'}
    ref={dialog} aria-labelledby="dashboard-detail-title" onClose={onClose}>
    <header className="profile-dialog-header">
      <h2 id="dashboard-detail-title">{title}</h2>
      <button type="button" className="profile-close" aria-label="Close details" onClick={() => dialog.current.close()}>×</button>
    </header>
    <div className="profile-dialog-content">{children}</div>
  </dialog>;
}

function DashboardAppointmentList({ query, timezone }) {
  const result = useData('/appointments?' + query);
  return <Result result={result}>{rows => <AppointmentTable rows={rows} timezone={timezone} />}</Result>;
}

const calendarMonth = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', timeZone: 'UTC' });
const calendarDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });

function DashboardRangeCalendar({ from, to, today, onApply }) {
  const [month, setMonth] = useState(from.slice(0, 8) + '01');
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  const [error, setError] = useState('');
  const first = new Date(month);
  const offset = (first.getUTCDay() + 6) % 7;
  function adjacentMonth(delta) {
    return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + delta, 1)).toISOString().slice(0, 10);
  }
  function selectDay(day) {
    setError('');
    if (end) {
      setStart(day);
      setEnd('');
      return;
    }
    const [earliest, latest] = [start, day].sort();
    if (latest > shift(earliest, 366)) {
      setError('Choose a date range of up to one year.');
      return;
    }
    setStart(earliest);
    setEnd(latest);
  }
  const count = (Date.parse(adjacentMonth(1)) - Date.parse(month)) / 86400000;
  return <div className="range-calendar">
    <p className="dashboard-caption">Select a start day and an end day on the calendar.</p>
    <div className="range-calendar-month">
      <button type="button" className="button secondary compact" aria-label="Previous month" onClick={() => setMonth(adjacentMonth(-1))}>‹</button>
      <strong aria-live="polite">{calendarMonth.format(first)}</strong>
      <button type="button" className="button secondary compact" aria-label="Next month" onClick={() => setMonth(adjacentMonth(1))}>›</button>
    </div>
    <div className="range-calendar-grid" role="group" aria-label={calendarMonth.format(first) + ' calendar'}>
      {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <span key={day} className="range-calendar-weekday" aria-hidden="true">{day}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={'empty-' + index} aria-hidden="true" />)}
      {Array.from({ length: count }, (_, index) => {
        const date = shift(month, index);
        const endpoint = date === start || date === end;
        const selected = endpoint || (date > start && date < end);
        return <button type="button" key={date} data-date={date} className={endpoint ? 'range-endpoint' : ''}
          aria-label={calendarDay.format(new Date(date))} aria-pressed={selected} aria-current={date === today ? 'date' : undefined}
          onClick={() => selectDay(date)}>{index + 1}</button>;
      })}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="range-calendar-actions">
      <p role="status">{dashboardDate.format(new Date(start))}{end ? ' – ' + dashboardDate.format(new Date(end)) : ' · Select an end day'}</p>
      <button type="button" className="button primary compact" disabled={!end} onClick={() => onApply(start,end)}>Apply date range</button>
    </div>
  </div>;
}

function Dashboard({ session, today, team, clinic, openSchedule }) {
  const [filters, setFilters] = useState({ from: today.slice(0, 8) + '01', to: today, doctor: '' });
  const [period, setPeriod] = useState('This month');
  const [customOpen, setCustomOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const ranges = [
    ['Today', today],
    ['This week', shift(today, -((new Date(today + 'T12:00Z').getUTCDay() + 6) % 7))],
    ['This month', today.slice(0, 8) + '01'],
  ];
  const query = new URLSearchParams(Object.fromEntries(Object.entries(filters).filter(([, value]) => value)));
  const result = useData('/dashboard?' + query);
  const appointments = useData('/appointments?' + query);
  const settings = parseJson(clinic?.settings);
  const clinicDetails = [
    ['Clinic',session.organization || session.clinic],
    ['Branch',branchLabel(session)], ['Contact',settings.phone],
    ['Hours',settings.weeklyHours ? weekdays.filter(day => settings.weeklyHours[day.toUpperCase()]).join(', ') || 'Closed all week'
      : [settings.days, [settings.open,settings.close].filter(Boolean).join('–')].filter(Boolean).join(' · ')],
    ['Address',settings.address], ['Email',settings.email],
  ].filter(([,value]) => value);
  const showDetails = (title, content) => setDetail({ title, content });
  return <div className="clinic-dashboard">
    <section className="dashboard-filters" aria-label="Activity filters">
      <div className="dashboard-filter-bar">
        <div className="dashboard-periods" role="group" aria-label="Activity date range">
          {ranges.map(([label, from]) => <button type="button" key={label} aria-pressed={period === label} onClick={() => {
            setPeriod(label);
            setFilters(current => ({ ...current, from, to: today }));
          }}>{label}</button>)}
        </div>
        <button type="button" className="button secondary compact" aria-haspopup="dialog" aria-expanded={customOpen} onClick={() => setCustomOpen(true)}>
          {period === 'Custom' ? filters.from + ' – ' + filters.to : 'Custom range'}
        </button>
        <select aria-label="Filter by clinician" value={filters.doctor} onChange={event =>
          setFilters(current => ({ ...current, doctor: event.target.value }))}>
          <option value="">All clinicians</option>
          {clinicianOptions(team, filters.doctor).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
    </section>
    {customOpen && <DashboardDetails title="Custom date range" compact onClose={() => setCustomOpen(false)}>
        <DashboardRangeCalendar from={filters.from} to={filters.to} today={today} onApply={(from,to) => {
          setFilters(current => ({ ...current, from, to }));
          setPeriod('Custom');
          setCustomOpen(false);
        }} />
    </DashboardDetails>}
    <Result result={result}>{data => {
      const upcoming = upcomingAppointments([...data.today,...data.upcoming]);
      const completed = data.today.filter(item => item.status === 'Completed');
      const appointmentList = rows => <AppointmentTable rows={rows} timezone={session.timezone} />;
      const rangeAppointments = <DashboardAppointmentList query={query.toString()} timezone={session.timezone} />;
      const activeClinicians = clinicianOptions(team);
      const workloadRows = data.workload.map((item,index) => [index,item.name,item.count]);
      const trendRows = data.trend.map(item => [item.day,item.day,item.count]);
      return <>
      <div className="dashboard-kpis">{[
        ['Appointments', data.statuses.reduce((sum,item) => sum + item.count,0), data.today.length + ' scheduled today', '▦', 'blue', rangeAppointments],
        ['Active patients', data.patients.active_patients, data.patients.new_patients + ' new in this period', '◎', 'mint', <DashboardPatientList />],
        ['Active clinicians', activeClinicians.length, 'At this location', '✚', 'purple',
          <Table columns={['Name','Role']} rows={activeClinicians.map(([id,name]) => [id,name,roleLabel(team.find(member => member.id === id)?.role)])} />],
        ['Completed today', completed.length,
          data.today.filter(item => ['Cancelled','No-show'].includes(item.status)).length + ' cancelled or no-show', '✓', 'orange', appointmentList(completed)],
      ].map(([label,value,note,icon,tone,content]) => <DashboardKpi key={label} label={label} value={value} note={note}
        icon={icon} tone={tone} onClick={() => showDetails(label,content)} />)}</div>
      <div className="dashboard-primary-grid">
        <DashboardPanel title="Appointments overview" icon="▥" onDetails={() => showDetails('Appointments overview', rangeAppointments)}>
          <Result result={appointments}>{rows => <AppointmentTrend rows={rows} from={filters.from} to={filters.to} timezone={session.timezone} />}</Result>
        </DashboardPanel>
        <DashboardPanel title="Appointment status" icon="◉" onDetails={() => showDetails('Appointment status',
          <Table columns={['Status','Appointments']} rows={data.statuses.map(item => [item.status,item.status,item.count])} />)}>
          <AppointmentStatus statuses={data.statuses} />
        </DashboardPanel>
        <DashboardPanel title="Upcoming appointments" action={<button className="link-button dashboard-link" aria-haspopup="dialog"
          onClick={() => showDetails('Upcoming appointments', <>{appointmentList(upcoming)}
            <button type="button" className="button secondary compact" onClick={() => openSchedule({ doctor: filters.doctor })}>Open appointment calendar</button></>)}>
          View all <span aria-hidden="true">→</span></button>}>
          <UpcomingAppointments rows={upcoming} today={today} timezone={session.timezone} />
        </DashboardPanel>
      </div>
      <div className="dashboard-secondary-grid">
        <DashboardPanel title="Today’s appointments" icon="▦" onDetails={() => showDetails('Today’s appointments', appointmentList(data.today))}>
          <Table columns={['Time','Patient','Status']} rows={data.today.map(item => [
            item.id, localDateTime(item.starts_at, session.timezone).slice(11), item.patient, <span className="status">{item.status}</span>,
          ])} empty="No appointments today." />
        </DashboardPanel>
        <DashboardPanel title="Clinician workload" icon="▥" onDetails={() => showDetails('Clinician workload',
          <Table columns={['Clinician','Appointments']} rows={workloadRows} />)}>
          {data.workload.length ? <ul className="dashboard-workload">{data.workload.map((item, index) => <li key={index}>
            <span>{item.name}</span><strong>{item.count}</strong>
            <progress max={Math.max(...data.workload.map(row => row.count))} value={item.count} aria-label={item.name + ' appointments'} />
          </li>)}</ul> : <p className="dashboard-caption">No clinician activity in this period.</p>}
        </DashboardPanel>
        <DashboardPanel title="Clinic summary" icon="✚" onDetails={() => showDetails('Clinic summary',
          <dl className="details">{clinicDetails.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>)}>
          <img className="dashboard-clinic-photo" src="/images/clinic-hero.jpg" alt="" loading="lazy" />
          <dl className="dashboard-clinic-details">
            {clinicDetails.filter(([label]) => label !== 'Email').map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </DashboardPanel>
      </div>
      <DashboardPanel title="New patient trend" icon="◎" onDetails={() => showDetails('New patient trend',
        <Table columns={['Date','New patients']} rows={trendRows} />)}><Table columns={['Date','New patients']} rows={trendRows} /></DashboardPanel>
    </>;
    }}</Result>
    {detail && <DashboardDetails title={detail.title} onClose={() => setDetail(null)}>{detail.content}</DashboardDetails>}
  </div>;
}

const demographics = [
  ['Date of birth', 'dob', 'date'], ['Gender', 'gender'], ['Address', 'address'], ['Emergency contact', 'emergencyName'],
  ['Emergency phone', 'emergencyPhone', 'tel'], ['Preferred contact channel', 'contactChannel'], ['Referral source', 'referral'],
  ['Administrative notes', 'notes', 'textarea'],
];
const historyFields = [
  ['Allergies and reactions', 'allergies'], ['Current medications', 'medications'], ['Medical conditions', 'conditions'],
  ['Surgeries and hospitalizations', 'surgeries'], ['Dental history', 'dental'], ['Previous dental procedures', 'procedures'],
  ['Tobacco history', 'tobacco'], ['Additional clinical notes', 'notes'], ['Last reviewed', 'reviewed', 'date'],
];

function PatientForm({ patient, onSave, onCancel }) {
  const details = parseJson(patient?.details);
  return <Form label={patient ? 'Save patient' : 'Register patient'} submit={async form => {
    const { name, phone, email, active, allowDuplicate, ...details } = values(form);
    const saved = await api(patient ? '/patients/' + patient.id : '/patients', patient ? 'PUT' : 'POST',
      { name, phone, email, active: !patient || !!active, allowDuplicate: !!allowDuplicate, details });
    onSave(saved);
  }}>
    <div className="fields">
      <Field label="Full name" name="name" value={patient?.name} required /><Field label="Phone" name="phone" type="tel" value={patient?.phone} required />
      <Field label="Email" name="email" type="email" value={patient?.email} />
      {demographics.map(([label, name, type]) => <Field key={name} label={label} name={name} value={details[name]} type={type} />)}
      {patient && <Field label="Active patient" name="active" type="checkbox" value={patient.active} />}
      <Field label="Continue after reviewing a duplicate warning" name="allowDuplicate" type="checkbox" />
    </div>
    <button type="button" className="button secondary compact" onClick={onCancel}>Cancel</button>
  </Form>;
}

function PatientProfile({ id, role, onClose, onChange }) {
  const result = useData('/patients/' + id);
  const [section, setSection] = useState('Overview');
  const [editing, setEditing] = useState(false);
  const [exportError, setExportError] = useState('');
  const clinical = ['owner', 'dentist'].includes(role);
  const writable = clinical || role === 'receptionist';
  return <Result result={result}>{patient => <div className="clinic-dashboard dashboard-section patient-profile">
    <DashboardPanel title={patient.name} icon="◎" action={<button className="link-button dashboard-link" onClick={onClose}>← Back to patients</button>}>
      <p className="muted">{patient.number} · {patient.active ? 'Active' : 'Archived'}</p>
      <div className="dashboard-periods record-navigation" role="group" aria-label="Patient record sections">
        {['Overview','Appointments',...(clinical ? ['Health history'] : []),'Consent',...(clinical ? ['Activity'] : [])].map(label =>
          <button key={label} type="button" aria-pressed={section === label} onClick={() => {
            setEditing(false); setSection(label);
          }}>{label}</button>)}
      </div>
      {section === 'Overview' && <>
      <div className="filter-actions">
        {writable && !editing && <button className="button primary compact" onClick={() => setEditing(true)}>Edit patient</button>}
        {clinical && <button className="button secondary compact" onClick={async () => {
          setExportError('');
          try {
            const record = await api('/patients/' + id + '/export', 'POST');
            const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a'); link.href = url; link.download = patient.number + '.json'; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000); result.refresh();
          } catch (error) { setExportError(error.message); }
        }}>Export record</button>}
      </div>
      {exportError && <p className="error" role="alert">{exportError}</p>}
      {editing ? <PatientForm patient={patient} onCancel={() => setEditing(false)} onSave={() => { setEditing(false); result.refresh(); onChange(); }} />
        : <dl className="details">{[['Phone', patient.phone], ['Email', patient.email], ...demographics.map(([label, name]) => [label, parseJson(patient.details)[name]])].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      </>}
    </DashboardPanel>
    {clinical && section === 'Health history' && <DashboardPanel title="Medical and dental history" icon="✚"><Form key={patient.history} submit={async form => {
      await api('/patients/' + id + '/history', 'PUT', values(form)); result.refresh();
    }}><div className="fields">{historyFields.map(([label, name, type]) => <Field key={name} label={label} name={name} type={type || 'textarea'} value={parseJson(patient.history)[name]} />)}</div></Form></DashboardPanel>}
    {section === 'Consent' && <DashboardPanel title="Consent history" icon="✓">
      <Table columns={['Type', 'Version', 'Decision', 'Recorded']} rows={patient.consents.map((item, index) => [index, item.kind, item.version, item.granted ? 'Granted' : 'Withdrawn', new Date(item.created_at).toLocaleString()])} />
      {writable && <Form label="Record decision" submit={async form => {
        const data = values(form);
        await api('/patients/' + id + '/consents', 'POST', { ...data, granted: data.granted === 'Granted' }); result.refresh();
      }}><div className="fields"><Field name="kind" label="Consent type" options={['Communications', 'Clinical photographs', 'Privacy notice']} /><Field name="version" label="Version" required /><Field name="granted" label="Decision" options={['Granted','Withdrawn']} /></div></Form>}
    </DashboardPanel>}
    {section === 'Appointments' && <DashboardPanel title="Appointment history" icon="▦"><Table columns={['Time','Clinician','Reason','Status']} rows={patient.appointments.map(item =>
      [item.id, new Date(item.starts_at).toLocaleString(), item.doctor, item.reason, item.status])} /></DashboardPanel>}
    {clinical && section === 'Activity' && <DashboardPanel title="Record activity" icon="▥"><Table columns={['Action', 'Recorded']} rows={patient.activity.map((item, index) => [index, item.action, new Date(item.occurred_at).toLocaleString()])} /></DashboardPanel>}
    {role === 'owner' && patient.active && section === 'Activity' && <DashboardPanel title="Merge duplicate records" icon="⇄">
      <p className="muted">Appointments and waitlist entries move to the selected patient. This record stays archived with its original history and consent.</p>
      <PatientPickerForm label="Merge into selected patient" excluded={id} submit={async ({ patient: target }) => {
        if (!window.confirm('Merge these patient records?')) return;
        await api('/patients/' + id + '/merge', 'POST', { target }); onClose(); onChange();
      }} />
    </DashboardPanel>}
  </div>}</Result>;
}

function Patients({ role }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useState({});
  const result = useData('/patients?' + new URLSearchParams({ q: query, status, page, ...filters }));
  if (selected) return <PatientProfile key={selected} id={selected} role={role} onClose={() => setSelected(null)} onChange={result.refresh} />;
  return <div className="clinic-dashboard dashboard-section">
    <DashboardPanel title="Patient directory" icon="◎" action={['owner','dentist','receptionist'].includes(role) &&
      <button className="button primary compact" onClick={() => setCreating(true)}>Register patient</button>}>
    <div className="dashboard-filters">
      <div className="dashboard-filter-bar">
        <input className="directory-search" type="search" aria-label="Search patients" value={query}
          onChange={event => { setQuery(event.target.value); setPage(0); }} placeholder="Search by name, number, phone, or email" />
        <div className="dashboard-periods" role="group" aria-label="Patient status">
          {['Active','Archived','All'].map(label => <button type="button" key={label} aria-pressed={status === label.toLowerCase()}
            onClick={() => { setStatus(label.toLowerCase()); setPage(0); }}>{label}</button>)}
        </div>
      </div>
      <details className="directory-filters"><summary>More filters</summary>
        <Form label="Apply filters" submit={form => { setPage(0); setFilters(Object.fromEntries(Object.entries(values(form)).filter(([, value]) => value))); }}>
          <div className="fields"><Field label="Registered from" name="registeredFrom" type="date" />
            <Field label="Registered to" name="registeredTo" type="date" />
            <Field label="Sort by" name="sort" options={[['name','Name'],['recent','Most recent']]} /></div>
        </Form>
      </details>
    </div>
    {creating && <DashboardDetails title="Register patient" onClose={() => setCreating(false)}>
      <PatientForm onCancel={() => setCreating(false)} onSave={patient => { setCreating(false); setSelected(patient.id); result.refresh(); }} />
    </DashboardDetails>}
    <Result result={result}>{patients => <>
      <Table columns={['Patient number', 'Name', 'Phone', 'Email', 'Status']} rows={patients.map(patient => [
        patient.id, patient.number, <button className="link-button" onClick={() => setSelected(patient.id)}>{patient.name}</button>, patient.phone, patient.email,
        <span className={patient.active ? 'status' : 'status muted-status'}>{patient.active ? 'Active' : 'Archived'}</span>,
      ])} empty="No patients match your search." />
      <div className="filter-actions"><button className="button secondary compact" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span><button className="button secondary compact" disabled={patients.length < 25} onClick={() => setPage(page + 1)}>Next</button></div>
    </>}</Result>
    </DashboardPanel>
  </div>;
}

function PatientPicker({ value, option, excluded, label = 'Choose a patient' }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(value ? { id: value, name: option || 'Registered patient' } : null);
  const results = useData('/patients?' + new URLSearchParams({ q: query, page }));
  const patients = (results.data || []).filter(patient => patient.id !== excluded);
  const choices = selected && !patients.some(patient => patient.id === selected.id) ? [selected, ...patients] : patients;
  return <div>
    <div className="fields">
      <label className="field">Find patient<input type="search" value={query} onChange={event => {
        setQuery(event.target.value);
        setPage(0);
      }} placeholder="Name, phone, or patient number" /></label>
      <label className="field">{label}
        <select name="patient" aria-label={label} value={selected?.id || ''} required
          onChange={event => setSelected(choices.find(patient => patient.id === event.target.value) || null)}>
          <option value="">{results.data ? 'Select an active patient' : results.error ? 'Patient list unavailable' : 'Loading patients…'}</option>
          {choices.map(patient => <option key={patient.id} value={patient.id}>{patient.name}{patient.number ? ' · ' + patient.number : ''}</option>)}
        </select>
      </label>
    </div>
    {results.error && <p className="error" role="alert">{results.error.message}</p>}
    {results.data && !patients.length && <p role="status" className="muted">No active patients found. Try another name or patient number.</p>}
    {(page > 0 || results.data?.length === 25) && <div className="filter-actions">
      <button type="button" className="button secondary compact" disabled={!page} onClick={() => setPage(page - 1)}>Previous patients</button>
      <span>Page {page + 1}</span>
      <button type="button" className="button secondary compact" disabled={results.data?.length !== 25} onClick={() => setPage(page + 1)}>Next patients</button>
    </div>}
  </div>;
}

function PatientPickerForm({ label, submit, excluded, children }) {
  return <Form label={label} submit={form => submit(values(form))}>
    <PatientPicker excluded={excluded} label={excluded ? 'Destination patient' : 'Patient for waitlist'} />{children}
  </Form>;
}

function AppointmentTable({ rows, timezone, edit, changeStatus, showMessage }) {
  return <Table columns={['Appointment start', 'Patient arrival', 'Patient', 'Clinician', 'Reason', 'Status', ...(edit ? ['Edit'] : []), ...(showMessage ? ['Confirmation'] : [])]} rows={rows.map(item => [
    item.id, timestamp(item.starts_at, timezone),
    parseJson(item.details).arrivalTime || localDateTime(item.starts_at, timezone).slice(11),
    item.patient, item.doctor, item.reason,
    changeStatus ? <select aria-label={'Status for ' + item.patient} value={item.status} onChange={event => changeStatus(item.id, event.target.value)}>{statuses.map(status => <option key={status}>{status}</option>)}</select> : <span className="status">{item.status}</span>,
    ...(edit ? [<button className="link-button" onClick={() => edit(item)}>Edit</button>] : []),
    ...(showMessage ? [['Cancelled', 'No-show'].includes(item.status) ? '—' :
      <button className="link-button" onClick={() => showMessage(item)}>Patient message</button>] : []),
  ])} empty="No appointments in this period." />;
}

function PatientMessage({ appointment, session, close }) {
  const [feedback, setFeedback] = useState('');
  const zone = { timeZone: session.timezone };
  const start = new Date(appointment.starts_at);
  const date = new Intl.DateTimeFormat('en-GB', { ...zone, dateStyle: 'full' }).format(start);
  const time = new Intl.DateTimeFormat('en-GB', { ...zone, timeStyle: 'short' }).format(start);
  const arrival = parseJson(appointment.details).arrivalTime;
  const arrivalNote = arrival && arrival !== time ? ' Please arrive at the clinic by ' + arrival + '.' : '';
  const tentative = appointment.status === 'Requested';
  const location = [session.organization || session.clinic, branchLabel(session)].filter(Boolean).join(', ');
  const message = 'Hi ' + appointment.patient + ', your ' + (tentative ? 'requested ' : '') +
    'appointment at ' + location + ' is on ' + date + ' at ' + time + ' (clinic local time).' +
    arrivalNote + (tentative ? ' This booking is awaiting confirmation.' : '');

  return <Panel title="Patient appointment message">
    <label className="field">Message to share<textarea autoFocus readOnly value={message} rows={3} /></label>
    <div className="filter-actions">
      <button className="button primary compact" onClick={async () => {
        try { await navigator.clipboard.writeText(message); setFeedback('Message copied.'); }
        catch { setFeedback('Select the message text to copy it.'); }
      }}>Copy message</button>
      <button className="button secondary compact" onClick={close}>Close</button>
      <span role="status">{feedback}</span>
    </div>
  </Panel>;
}

function AppointmentForm({ appointment, session, team, day, settings, close, saved }) {
  const [walkIn, setWalkIn] = useState(false);
  const [newPatient, setNewPatient] = useState(null);
  const data = parseJson(appointment?.details);
  const existingStart = appointment ? localDateTime(appointment.starts_at, session.timezone) : null;
  const [startTime, setStartTime] = useState(existingStart?.slice(11) || '');
  const [endOverride, setEndOverride] = useState(null);
  const duration = appointment
    ? (Date.parse(appointment.ends_at) - Date.parse(appointment.starts_at)) / 60000
    : Number(settings.duration) || 30;
  const minutesUntilEnd = startTime ? Date.parse('1970-01-01T' + startTime + ':00Z') / 60000 + duration : NaN;
  const suggestedEnd = minutesUntilEnd >= 0 && minutesUntilEnd < 1440
    ? new Date(minutesUntilEnd * 60000).toISOString().slice(11, 16) : '';
  const categories = String(settings.services || '').split(',').map(item => item.trim()).filter(Boolean);
  return <>
    {!appointment && <button className="link-button" onClick={() => setWalkIn(!walkIn)}>{walkIn ? 'Close registration' : 'Register a patient in this booking'}</button>}
    {walkIn && <PatientForm onCancel={() => setWalkIn(false)} onSave={patient => { setNewPatient(patient); setWalkIn(false); }} />}
    <Form label={appointment ? 'Save appointment' : 'Book appointment'} submit={async form => {
      const { date, startTime, endTime, ...data } = values(form);
      await api(appointment ? '/appointments/' + appointment.id : '/appointments', appointment ? 'PUT' : 'POST', {
        ...data, start: date + 'T' + startTime, end: date + 'T' + endTime, reminder: !!data.reminder,
      });
      saved(date);
    }}>
      <PatientPicker key={newPatient?.id} value={newPatient?.id || appointment?.patient_id} option={newPatient?.name || appointment?.patient} />
      <div className="fields">
        <DoctorField team={team} value={appointment?.doctor_id} required />
        <Field label="Chair or room" name="chair" value={appointment?.chair} />
      </div>
      <fieldset className="booking-times">
        <legend>Appointment times · {session.timezone}</legend>
        <div className="fields">
          <Field label="Appointment date" name="date" type="date" value={existingStart?.slice(0, 10) || day} required />
          <label className="field">Appointment start time
            <input name="startTime" type="time" value={startTime} onChange={event => setStartTime(event.target.value)} required />
          </label>
          <label className="field">Appointment end time
            <input name="endTime" type="time" value={endOverride ?? suggestedEnd} onChange={event => setEndOverride(event.target.value)} required />
          </label>
          <div>
            <Field label="Patient arrival time (optional)" name="arrivalTime" type="time" value={data.arrivalTime}
              aria-describedby="arrival-time-help" />
            <small id="arrival-time-help">When the patient should come to the clinic. Leave blank to use the appointment start time.</small>
          </div>
        </div>
      </fieldset>
      <div className="fields">
        <Field label="Appointment reason" name="reason" value={appointment?.reason} list="appointment-types" required />
        <datalist id="appointment-types">{categories.map(item => <option key={item} value={item} />)}</datalist>
        <Field label="Status" name="status" value={appointment?.status || 'Confirmed'} options={statuses} />
        <Field label="Booking source" name="source" options={['Phone', 'Walk-in', 'In person', 'Other']} value={data.source || 'Phone'} />
        <Field label="Notes" name="notes" value={data.notes} type="textarea" />
        <Field label="Record reminder preference" name="reminder" type="checkbox" value={data.reminder} />
      </div>
      <button type="button" className="button secondary compact" onClick={close}>Cancel</button>
    </Form>
  </>;
}

function Schedule({ session, team, today, settings, upcoming }) {
  const [day, setDay] = useState(today);
  const [view, setView] = useState(upcoming ? 'List' : 'Week');
  const [doctor, setDoctor] = useState(upcoming?.doctor || '');
  const [upcomingOnly, setUpcomingOnly] = useState(Boolean(upcoming));
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [messageId, setMessageId] = useState(null);
  const [summary, setSummary] = useState(null);
  const weekStart = shift(day, -((new Date(day + 'T12:00Z').getUTCDay() + 6) % 7));
  const from = view === 'Month' ? day.slice(0, 8) + '01' : view === 'Week' ? weekStart : day;
  const to = view === 'Month' ? new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10)
    : shift(from, view === 'Week' ? 6 : view === 'List' ? (upcomingOnly ? 14 : 30) : 0);
  const result = useData('/appointments?' + new URLSearchParams({ from, to, ...(doctor ? { doctor } : {}) }));
  const waitlist = useData('/waitlist');
  const reminders = useData('/appointments/reminders');
  const visible = rows => upcomingOnly ? upcomingAppointments(rows) : rows;
  const monthOffset = (new Date(from).getUTCDay() + 6) % 7;
  const writable = ['owner','dentist','receptionist'].includes(session.role);
  const changeStatus = session.role !== 'auditor' ? async (id, status) => {
    setNotice('');
    try { await api('/appointments/' + id + '/status', 'PATCH', { status }); result.refresh(); reminders.refresh(); }
    catch (error) { setNotice(error.message); }
  } : null;
  return <div className="clinic-dashboard appointment-workspace">
    <Result result={result}>{rows => {
      const records = visible(rows);
      const cards = [
        ['Appointments',records,'In the selected period','▦','blue'],
        ['Confirmed',records.filter(item => item.status === 'Confirmed'),'Ready for the clinic','◷','mint'],
        ['Checked in',records.filter(item => item.status === 'Checked in' || item.status === 'In progress'),'Arrived or in progress','◎','purple'],
        ['Completed',records.filter(item => item.status === 'Completed'),'Finished visits','✓','orange'],
      ];
      return <div className="dashboard-kpis">{cards.map(([label,items,note,icon,tone]) =>
        <DashboardKpi key={label} label={label} value={items.length} note={note} icon={icon} tone={tone}
          onClick={() => setSummary({ label, items })} />)}</div>;
    }}</Result>
    <DashboardPanel title="Clinic schedule" icon="▦" action={writable && <button className="button primary compact" onClick={() => setEditing({})}>Book appointment</button>}>
      <div className="dashboard-filters schedule-filters">
        <div className="dashboard-filter-bar">
          <div className="dashboard-periods" role="group" aria-label="Schedule view">
            {['Day','Week','Month','List'].map(item => <button type="button" key={item} aria-pressed={view === item} onClick={() => {
              setView(item);
              setUpcomingOnly(false);
            }}>{item}</button>)}
          </div>
          <input aria-label="Schedule date" type="date" value={day} onChange={e => {
            if (!e.target.value) return;
            setDay(e.target.value);
            setUpcomingOnly(false);
          }} />
          <select aria-label="Filter by clinician" value={doctor} onChange={e => setDoctor(e.target.value)}>
            <option value="">All clinicians</option>
            {clinicianOptions(team, doctor).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
      </div>
      {upcomingOnly && <p className="dashboard-caption">Upcoming appointments from the dashboard · Next 14 days</p>}
      {notice && <p className="error" role="alert">{notice}</p>}
      {editing && <DashboardDetails title={editing.id ? 'Edit appointment' : 'Book appointment'} onClose={() => setEditing(null)}>
        <AppointmentForm key={editing.id || 'new'} appointment={editing.id ? editing : null} session={session} team={team} settings={settings} day={day} close={() => setEditing(null)}
          saved={date => { setDay(date); setUpcomingOnly(false); setEditing(null); result.refresh(); reminders.refresh(); }} />
      </DashboardDetails>}
      <Result result={result}>{rows => <>
        {view !== 'List' && <div className={'calendar calendar-' + view.toLowerCase()}>
          {view === 'Month' && Array.from({length:monthOffset}, (_, index) => <div className="calendar-placeholder" key={index} aria-hidden="true" />)}
          {Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 }, (_, i) => shift(from, i)).map(date => (
            <div className="calendar-day" key={date} aria-current={date === today ? 'date' : undefined}>
              <strong>{new Date(date + 'T12:00Z').toLocaleDateString(undefined, { day: 'numeric', weekday: 'short', timeZone: 'UTC' })}</strong>
              {branchDay(settings,date) === null && <small className="calendar-closure">{settings.holidays?.includes(date) ? 'Holiday' : 'Closed'}</small>}
              {rows.filter(item => dateIn(new Date(item.starts_at), session.timezone) === date).map(item => writable ?
                <button className="calendar-item" key={item.id} onClick={() => setEditing(item)}>{localDateTime(item.starts_at, session.timezone).slice(11)} {item.patient}</button>
                : <span className="calendar-item" key={item.id}>{item.patient}</span>)}
            </div>
          ))}
        </div>}
        {view === 'List' && <AppointmentTable rows={visible(rows)} timezone={session.timezone} edit={writable ? setEditing : null} changeStatus={changeStatus}
          showMessage={writable ? item => setMessageId(item.id) : null} />}
      </>}</Result>
    </DashboardPanel>
    {view !== 'List' && <DashboardPanel title="Appointments in this view" icon="▥">
      <Result result={result}>{rows => <AppointmentTable rows={visible(rows)} timezone={session.timezone}
        edit={writable ? setEditing : null} changeStatus={changeStatus} showMessage={writable ? item => setMessageId(item.id) : null} />}</Result>
    </DashboardPanel>}
    {summary && <DashboardDetails title={summary.label} onClose={() => setSummary(null)}>
      <AppointmentTable rows={summary.items} timezone={session.timezone} />
    </DashboardDetails>}
    {result.data?.some(item => item.id === messageId) && <PatientMessage key={messageId}
      appointment={result.data.find(item => item.id === messageId)} session={session} close={() => setMessageId(null)} />}
    <div className="appointment-support-grid">
    <DashboardPanel title="Internal reminder queue" icon="◷">
      <Result result={reminders}>{rows => <Table columns={['Patient','Appointment','Reason', ...(changeStatus ? ['Action'] : [])]}
        rows={rows.map(item => [item.id, item.patient, timestamp(item.starts_at, session.timezone), item.reason,
          ...(changeStatus ? [<button className="link-button" onClick={async () => {
            try { await api('/appointments/' + item.id + '/reminder', 'PATCH'); reminders.refresh(); }
            catch (error) { setNotice(error.message); }
          }}>Mark reviewed</button>] : [])])} empty="No reminders are waiting for review." />}</Result>
    </DashboardPanel>
    <DashboardPanel title="Waitlist" icon="▤">
      <Result result={waitlist}>{rows => <Table columns={['Patient','Notes', ...(writable ? ['Action'] : [])]} rows={rows.map(item => [
        item.id, item.name, item.notes, ...(writable ? [<button className="link-button" onClick={async () => {
          try { await api('/waitlist/' + item.id, 'DELETE'); waitlist.refresh(); }
          catch (error) { setNotice(error.message); }
        }}>Remove</button>] : []),
      ])} />}</Result>
      {writable && <PatientPickerForm label="Add to waitlist" submit={async data => { await api('/waitlist', 'POST', data); waitlist.refresh(); }}>
        <Field label="Preferred availability or notes" name="notes" />
      </PatientPickerForm>}
    </DashboardPanel>
    </div>
  </div>;
}

const clinicFields = [
  ['Display name','name'], ['Legal name','legalName'], ['Address','address'], ['Phone','phone','tel'], ['Email','email','email'],
  ['Website','website','url'], ['Logo URL','logo','url'], ['Timezone','timezone'], ['Locale','locale'], ['Currency','currency'],
  ['Date format','dateFormat'],
  ['Appointment duration (minutes)','duration','number'], ['Booking buffer (minutes)','buffer','number'],
  ['Consultation fee','fee','number'], ['Services (comma-separated)','services'], ['Patient number prefix','patientPrefix'],
  ['Invoice prefix','invoicePrefix'],
];

function BranchHours({ settings, onSave }) {
  const legacyDays = (settings.days || '').split(',').map(day => day.trim().toUpperCase()).filter(Boolean);
  const [week, setWeek] = useState(() => Object.fromEntries(weekdays.map(day => {
    const key = day.toUpperCase();
    const hours = settings.weeklyHours?.[key];
    return [key, {
      enabled: settings.weeklyHours ? Boolean(hours) : !legacyDays.length || legacyDays.includes(key),
      open: hours?.open || settings.open || '09:00',
      close: hours?.close || settings.close || '17:00',
    }];
  })));
  const [holidays, setHolidays] = useState(settings.holidays || []);
  const [newHoliday, setNewHoliday] = useState('');
  const [saved, setSaved] = useState(false);

  function updateDay(key, patch) {
    setSaved(false);
    setWeek(current => ({ ...current, [key]: { ...current[key], ...patch } }));
  }

  return <div className="branch-hours-card"><DashboardPanel title="Weekly hours and holidays" icon="▦">
    <Form label="Save hours and holidays" submit={async () => {
      const weeklyHours = Object.fromEntries(Object.entries(week).map(([key,{ enabled,open,close }]) =>
        [key, enabled ? { open,close } : null]));
      await api('/clinic/hours','PUT',{ weeklyHours, holidays });
      setSaved(true);
      onSave();
    }}>
      <div className="branch-hours-grid">
        <div className="table-wrap"><table className="branch-hours-table">
          <thead><tr>{['Day','Open','Opens at','Closes at'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{weekdays.map(day => {
            const key = day.toUpperCase();
            const item = week[key];
            return <tr key={key}>
              <th scope="row">{day}</th>
              <td><input type="checkbox" aria-label={day + ' open'} checked={item.enabled} onChange={event => updateDay(key,{ enabled:event.target.checked })} /></td>
              <td><input type="time" aria-label={day + ' opens at'} value={item.open} disabled={!item.enabled} required={item.enabled}
                onChange={event => updateDay(key,{ open:event.target.value })} /></td>
              <td><input type="time" aria-label={day + ' closes at'} value={item.close} disabled={!item.enabled} required={item.enabled}
                onChange={event => updateDay(key,{ close:event.target.value })} /></td>
            </tr>;
          })}</tbody>
        </table></div>
        <section className="branch-holidays">
          <h3>Holiday closures</h3>
          <p className="dashboard-caption">Holiday dates block new bookings. Existing appointments stay on the calendar.</p>
          <div className="branch-holiday-controls">
            <label className="field">Holiday date<input type="date" value={newHoliday} onChange={event => setNewHoliday(event.target.value)} /></label>
            <button type="button" className="button secondary compact" disabled={!newHoliday || holidays.includes(newHoliday)}
              onClick={() => {
                setHolidays([...holidays,newHoliday].sort());
                setNewHoliday('');
                setSaved(false);
              }}>Add holiday</button>
          </div>
          {holidays.length ? <ul className="branch-holiday-list">{holidays.map(date => <li key={date}>
            <time dateTime={date}>{calendarDay.format(new Date(date))}</time>
            <button type="button" className="link-button" aria-label={'Remove holiday ' + date} onClick={() => {
              setHolidays(holidays.filter(day => day !== date)); setSaved(false);
            }}>Remove</button>
          </li>)}</ul> : <p className="dashboard-caption">No holidays scheduled.</p>}
        </section>
      </div>
      {saved && <p role="status">Hours and holidays saved.</p>}
    </Form>
  </DashboardPanel></div>;
}

function ClinicSettings({ clinic, team, refresh }) {
  const [saved, setSaved] = useState(false);
  const settings = { locale: 'en-IN', currency: 'INR', dateFormat: 'dd/MM/yyyy', duration: '30', patientPrefix: 'PT', ...parseJson(clinic.settings), name: clinic.name, timezone: clinic.timezone };
  const steps = [
    ['Create your clinic',clinic.name],
    ['Add contact details',settings.email && settings.phone],
    ['Set working hours',settings.weeklyHours || (settings.open && settings.close && settings.days)],
    ['Invite your team',team.some(member => member.role !== 'owner')],
  ];
  const completed = steps.filter(([,done]) => done).length;
  return <div className="clinic-dashboard dashboard-section clinic-settings-grid">
    <BranchHours settings={settings} onSave={refresh} />
    <DashboardPanel title="Current branch settings" icon="✚">
      <Form label="Save clinic settings" submit={async form => {
        await api('/clinic', 'PUT', values(form)); setSaved(true); refresh();
      }}>
        {[
          ['Clinic and contact details',clinicFields.slice(0,7)],
          ['Language and region',clinicFields.slice(7,11)],
          ['Appointment settings',clinicFields.slice(11,15)],
          ['Record numbering and duplicates',clinicFields.slice(15)],
        ].map(([title,fields],index) => <fieldset className="settings-group" key={title}><legend>{title}</legend>
          <div className="fields">{fields.map(([label, name, type]) =>
        <Field key={name} label={label} name={name} type={type} value={settings[name]} required={['name','phone','email','timezone'].includes(name)}
          min={type === 'number' ? (name === 'duration' ? 5 : 0) : undefined} max={name === 'buffer' ? 120 : undefined} step={name === 'fee' ? '0.01' : undefined} />)}
          {index === 3 && <Field label="Match duplicates by" name="duplicateMethod" value={settings.duplicateMethod || 'Phone or email'} options={['Phone or email','Phone only','Email only']} />}
          </div>
        </fieldset>)}
        {saved && <p role="status">Clinic settings saved.</p>}
      </Form>
    </DashboardPanel>
    <div className="dashboard-section">
    <DashboardPanel title="Setup checklist" icon="✓">
      <p className="dashboard-caption">{completed} of {steps.length} steps complete</p>
      <progress className="setup-progress" aria-label="Clinic setup progress" max={steps.length} value={completed} />
      <ul className="checklist settings-checklist">{steps.map(([label,done]) => <li key={label}>
        <span className={done ? 'setup-step done' : 'setup-step'} aria-label={done ? 'Complete' : 'Pending'}>{done ? '✓' : '○'}</span>{label}
      </li>)}</ul>
    </DashboardPanel>
    </div>
  </div>;
}

const staffFields = [
  ['Phone','phone','tel'], ['Job title','title'], ['Joining date','joined','date'], ['Qualification','qualification'],
  ['Professional registration','registration'], ['Specialization','specialization'], ['Photo URL','photo','url'],
  ['Working days (comma-separated weekdays)','days'], ['Starts','open','time'], ['Ends','close','time'],
  ['Default appointment duration','duration','number'], ['Default consultation fee','fee','number'],
];

function Team({ team, owner, refresh }) {
  const [invite, setInvite] = useState(null);
  const [inviting, setInviting] = useState(false);
  const pending = useData(owner ? '/team/invitations' : null);
  const [editing, setEditing] = useState(null);
  const [mailStatus, setMailStatus] = useState('');
  const [sending, setSending] = useState(false);
  return <div className="clinic-dashboard dashboard-section">
    <DashboardPanel title="Team directory" icon="◈" action={owner && <button className="button primary compact" onClick={() => {
      setInvite(null); setMailStatus(''); setInviting(true);
    }}>Invite team member</button>}><Table columns={['Name', 'Role', 'Status', ...(owner ? ['Email', 'Edit'] : [])]}
      rows={team.map(person => [person.id, person.name, roleLabel(person.role), <span className={person.active ? 'status' : 'status muted-status'}>{person.active ? 'Active' : 'Inactive'}</span>,
        ...(owner ? [person.email, person.role === 'owner' ? '' : <button className="link-button" onClick={() => setEditing(person)}>Edit</button>] : [])])} />
      {editing && <DashboardDetails title={'Edit ' + editing.name} onClose={() => setEditing(null)}>
      <Form key={editing.id} label="Save team member" submit={async form => {
        const data = values(form); await api('/team/' + editing.id, 'PUT', { ...data, active: !!data.active }); setEditing(null); refresh();
      }}>
        <div className="fields"><Field label="Name" name="name" value={editing.name} required /><Field label="Role" name="role" options={staffRoles} value={editing.role} />
          {staffFields.map(([label, name, type]) => <Field key={name} label={label} name={name} type={type} value={parseJson(editing.details)[name]} step={name === 'fee' ? '0.01' : undefined} />)}
          <Field label="Active access" name="active" type="checkbox" value={editing.active} /></div>
        <button type="button" className="button secondary compact" onClick={() => setEditing(null)}>Cancel</button>
      </Form></DashboardDetails>}
    </DashboardPanel>
    {owner && inviting && <DashboardDetails title="Invite a team member" compact onClose={() => setInviting(false)}>
      {!invite && <Form label="Create invitation" submit={async form => {
        const body = values(form);
        const result = await api('/team/invitations', 'POST', body);
        setMailStatus('');
        setInvite({ email: body.email, link: location.origin + result.path, emailEnabled: result.emailEnabled });
        pending.refresh();
      }}><div className="fields"><Field label="Name" name="name" required /><Field label="Email" name="email" type="email" required />
        <Field label="Invitation role" name="role" options={[[ '', 'Choose a role' ], ...staffRoles]} required /></div></Form>}
      {invite && <>
        <p>Invitation ready for <strong>{invite.email}</strong>. Share the link so they can set their password.</p>
        <div className="invite-result"><label>Invitation link<input readOnly value={invite.link} onFocus={event => event.target.select()} /></label>
        <button type="button" className="button primary compact" onClick={async () => {
          try { await navigator.clipboard.writeText(invite.link); setMailStatus('Link copied.'); }
          catch { setMailStatus('Select the invitation link to copy it.'); }
        }}>Copy link</button>
        <a className="button secondary compact" href={'mailto:' + invite.email + '?subject=' + encodeURIComponent('Join your clinic on DentoBee') + '&body=' + encodeURIComponent(invite.link)}>Open email draft</a>
        {invite.emailEnabled && <button className="button primary compact" disabled={sending || mailStatus === 'Invitation sent.'} onClick={async () => {
          setSending(true);
          try {
            const token = new URL(invite.link).searchParams.get('token');
            await api('/team/invitations/email','POST',{token}); setMailStatus('Invitation sent.');
          } catch (error) { setMailStatus(error.message); }
          finally { setSending(false); }
        }}>{sending ? 'Sending…' : 'Send invitation'}</button>}
      </div></>}
      {mailStatus && <p role="status">{mailStatus}</p>}
    </DashboardDetails>}
    {owner && <DashboardPanel title="Pending invitations" icon="◷">
      <Result result={pending}>{rows => <Table columns={['Name','Email','Role','Status']} rows={rows.map((item,index) =>
        [index,item.name,item.email,roleLabel(item.role),<span className="status pending-status">Awaiting acceptance</span>])} empty="No pending invitations." />}</Result>
    </DashboardPanel>}
  </div>;
}

const tabs = [['dashboard','Dashboard','⌂'],['schedule','Appointments','▦'],['patients','Patients','◎'],['team','Team','◈'],['clinic','Add new branch','⚙']];

function UserProfile({ session, profile, onSave, onClose }) {
  const dialog = useRef(null);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog className="profile-dialog" ref={dialog} onClose={onClose} aria-labelledby="profile-title">
    <header className="profile-dialog-header">
      <h2 id="profile-title">{editing ? 'Edit profile' : 'My profile'}</h2>
      <button type="button" className="profile-close" aria-label="Close profile" onClick={() => dialog.current.close()}>×</button>
    </header>
    <div className="profile-dialog-content">
      <Result result={profile}>{details => editing
        ? <ProfileEditor profile={details} onSave={async body => {
          await api('/profile', 'PUT', body);
          profile.refresh();
          onSave();
          setEditing(false);
          setSaved(true);
        }} />
        : <ProfileSummary profile={details} session={session} />}</Result>
      {saved && <p role="status">Profile updated.</p>}
      {logoutError && <p role="alert" className="error">{logoutError}</p>}
      <div className="profile-dialog-actions">
        {editing
          ? <button type="button" className="button secondary compact" onClick={() => setEditing(false)}>Cancel edits</button>
          : <>
            {profile.data && <button type="button" className="button primary compact" onClick={() => {
              setSaved(false);
              setEditing(true);
            }}>Edit profile</button>}
            <button type="button" className="button secondary compact" onClick={async () => {
              setLogoutError('');
              try { await api('/logout', 'POST'); location.assign('/login'); }
              catch (error) { setLogoutError(error.message); }
            }}>Log out</button>
          </>}
      </div>
    </div>
  </dialog>;
}

function ProfileSummary({ profile, session }) {
  const details = [
    ['Sign-in email',session.email], ['Phone number',profile.phone], ['Specialization',profile.specialization],
    ['Education and qualifications',profile.education], ['Years of experience',profile.yearsExperience],
    ['Career patients treated',profile.patientsTreated], ['Work experience',profile.workExperience], ['Professional bio',profile.bio],
  ];
  return <>
    <div className="profile-photo profile-summary">
      {profile.profileImage ? <img alt="Profile photo" src={profile.profileImage} /> :
        <span aria-hidden="true">{profile.name.trim().slice(0,1).toUpperCase()}</span>}
      <div><h3>{profile.name}</h3><p>{roleLabel(session.role)} · {session.clinic}</p></div>
    </div>
    <dl className="details">{details.filter(([,value]) => value !== null && value !== undefined && value !== '').map(([label,value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </>;
}

function ProfileEditor({ profile, onSave }) {
  const [photo, setPhoto] = useState(undefined);
  const [photoError, setPhotoError] = useState('');
  const image = photo ?? profile.profileImage;

  return <Form label="Save profile" submit={async form => {
    const { photoFile, ...details } = values(form);
    if (photoFile?.size && photo === undefined) throw new Error('Wait for the photo preview before saving.');
    await onSave({ ...details, ...(photo === undefined ? {} : { profileImage: photo }) });
  }}>
    <div className="profile-photo">
      {image ? <img alt="Profile photo" src={image} /> : <span aria-hidden="true">{profile.name.trim().slice(0,1).toUpperCase()}</span>}
      <div>
        <label className="field">Profile photo
          <input type="file" name="photoFile" accept="image/png,image/jpeg" onChange={event => {
            const input = event.currentTarget;
            const file = input.files[0];
            if (!file) return;
            setPhotoError('');
            if (file.size > 512 * 1024 || !['image/jpeg','image/png'].includes(file.type)) {
              setPhotoError('Choose a JPEG or PNG image up to 512 KB.');
              input.value = '';
              return;
            }
            const reader = new FileReader();
            setPhoto(undefined);
            reader.onload = () => { if (input.files[0] === file) setPhoto(reader.result); };
            reader.onerror = () => setPhotoError('The selected image could not be opened.');
            reader.readAsDataURL(file);
          }} />
        </label>
        {image && <button type="button" className="link-button" onClick={event => {
          event.currentTarget.form.elements.photoFile.value = '';
          setPhoto('');
        }}>Remove photo</button>}
        {photoError && <p role="alert" className="error">{photoError}</p>}
      </div>
    </div>
    <div className="fields">
      <Field label="Full name" name="name" value={profile.name} maxLength={120} autoComplete="name" required />
      <Field label="Phone number" name="phone" type="tel" value={profile.phone} maxLength={40} autoComplete="tel" />
    </div>
    <h3>Education and career</h3>
    <div className="fields">
      <Field label="Education and qualifications" name="education" type="textarea" value={profile.education} maxLength={1200} />
      <Field label="Work experience" name="workExperience" type="textarea" value={profile.workExperience} maxLength={2000} />
      <Field label="Specialization" name="specialization" value={profile.specialization} maxLength={160} />
      <Field label="Years of experience" name="yearsExperience" type="number" value={profile.yearsExperience} min={0} max={90} step={1} />
      <div>
        <Field label="Career patients treated" name="patientsTreated" type="number" value={profile.patientsTreated} min={0} max={10000000} step={1}
          aria-describedby="career-count-help" />
        <small id="career-count-help">Enter your own total, including patients treated before DentoBee.</small>
      </div>
      <Field label="Professional bio" name="bio" type="textarea" value={profile.bio} maxLength={1200} />
    </div>
  </Form>;
}

function ClinicSelection({ session, onSelect, onClose }) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const locations = session.clinics?.length ? session.clinics : [{ id: session.id, name: session.clinic }];
  const organizations = locations.reduce((groups, item) => {
    const organization = item.organization || session.organization || session.clinic;
    if (!groups.has(organization)) groups.set(organization, []);
    groups.get(organization).push(item);
    return groups;
  }, new Map());
  return <DashboardDetails title="Select a branch" compact onClose={onClose}>
    {[...organizations].map(([organization, branches]) => <section className="branch-group" key={organization}>
      <h3>{organization}</h3>
      <ul className="clinic-location-list">{branches.map(item => {
      const current = item.id === session.id;
      return <li key={item.id}>
        <button type="button" className="clinic-location-option" aria-current={current ? 'true' : undefined}
          disabled={pending !== null} onClick={async () => {
            if (current) { onClose(); return; }
            setError('');
            setPending(item.id);
            try { await onSelect(item.id); }
            catch (failure) { setError(failure.message); setPending(null); }
          }}>
          <span className="clinic-location-icon" aria-hidden="true">✚</span><strong>{item.name}</strong>
          <span className="clinic-location-status">{current ? 'Current branch' : pending === item.id ? 'Opening…' : 'Open'}</span>
        </button>
      </li>;
      })}</ul>
    </section>)}
    {error && <p role="alert" className="error">{error}</p>}
  </DashboardDetails>;
}

function ClinicWorkspace({ session, refreshSession }) {
  const team = useData('/team');
  const clinic = useData('/clinic');
  const profile = useData('/profile');
  const [page, setPage] = useState('dashboard');
  const [scheduleContext, setScheduleContext] = useState(null);
  const [profileOpen, setProfileOpen] = useState(() => new URLSearchParams(location.search).get('view') === 'profile');
  const [locationsOpen, setLocationsOpen] = useState(false);
  const today = dateIn(new Date(), session.timezone);
  const owner = session.role === 'owner';
  const avatar = profile.data?.profileImage;
  const initials = session.name.trim().split(/\s+/).map(part => part[0]).filter(Boolean);
  const avatarLabel = (initials.length > 1 ? initials[0] + initials.at(-1) : initials[0] || '').toLocaleUpperCase();
  async function switchClinic(id) {
    await api('/session/clinic/' + id, 'POST');
    location.reload();
  }
  return <div className="workspace">
    <aside className="workspace-sidebar">
      <div className="workspace-brand"><Brand /></div>
      <button type="button" className="workspace-clinic" aria-label="Select branch" aria-haspopup="dialog"
        aria-expanded={locationsOpen} onClick={() => setLocationsOpen(true)}>
        <span className="workspace-clinic-icon" aria-hidden="true">✚</span>
        <span className="workspace-clinic-name"><strong>{session.organization || session.clinic}</strong>
          <small>{branchLabel(session) || 'Select branch'}</small></span>
        <span aria-hidden="true">⌄</span>
      </button>
      <nav aria-label="Workspace">{tabs.filter(([id]) => id !== 'clinic' || owner).map(([id, label, icon]) =>
        <button key={id} className={page === id ? 'current' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => {
          setScheduleContext(null);
          setPage(id);
        }}><span aria-hidden="true">{icon}</span>{label}</button>)}</nav>
    </aside>
    <main className="workspace-main">
      <div className="workspace-top"><div><h1>{tabs.find(([id]) => id === page)?.[1]}</h1><p className="workspace-location">
        {[session.organization || session.clinic, branchLabel(session)].filter(Boolean).join(' · ')}
      </p></div>
        <button className="header-account workspace-account" type="button" aria-label="My profile" aria-haspopup="dialog" aria-expanded={profileOpen}
          title={session.name} onClick={() => setProfileOpen(true)}>
          <span className="workspace-avatar" aria-hidden="true">
            {avatar ? <img src={avatar} alt="" /> : <span>{avatarLabel}</span>}
          </span>
          <span className="account-identity">
            <strong>{session.name}</strong>
            <small>{owner ? 'Clinic owner' : roleLabel(session.role)}</small>
          </span>
          <span className="account-chevron" aria-hidden="true">›</span>
        </button></div>
      {locationsOpen && <ClinicSelection session={session} onSelect={switchClinic} onClose={() => setLocationsOpen(false)} />}
      {page === 'patients' && <Patients role={session.role} />}
      {profileOpen && <UserProfile session={session} profile={profile} onSave={() => { refreshSession(); team.refresh(); }} onClose={() => {
        setProfileOpen(false);
        const url = new URL(location.href);
        if (url.searchParams.get('view') === 'profile') {
          url.searchParams.delete('view');
          history.replaceState(history.state, '', url);
        }
      }} />}
      {page === 'dashboard' && <Result result={team}>{members => <Dashboard session={session} today={today} team={members}
        clinic={clinic.data} openSchedule={context => { setScheduleContext(context); setPage('schedule'); }} />}</Result>}
      {page === 'team' && <Result result={team}>{members => <Team team={members} owner={owner} refresh={team.refresh} />}</Result>}
      {page === 'schedule' && <Result result={team}>{members => <Result result={clinic}>{config =>
        <Schedule key={scheduleContext ? 'upcoming' : 'calendar'} session={session} team={members} today={today}
          settings={parseJson(config.settings)} upcoming={scheduleContext} />}</Result>}</Result>}
      {page === 'clinic' && owner && <Result result={clinic}>{config => <ClinicSettings clinic={config} team={team.data || []}
        refresh={() => { clinic.refresh(); refreshSession(); }} />}</Result>}
    </main>
  </div>;
}

export default function Workspace() {
  const session = useData('/session');
  useEffect(() => { if (session.error?.status === 401) location.replace('/login'); }, [session.error]);
  if (session.data) setClinicScope(session.data.id);
  return <Result result={session}>{account => <ClinicWorkspace key={account.id} session={account} refreshSession={session.refresh} />}</Result>;
}
