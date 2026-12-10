let activeClinic;

export function setClinicScope(id) {
  activeClinic = id;
}

export async function api(path, method = 'GET', data) {
  const response = await fetch('/api/v1' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-DentoBee-Request': 'DentoBee',
      ...(activeClinic && path !== '/session' && !path.startsWith('/session/clinic/') ? { 'X-DentoBee-Clinic': activeClinic } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const raw = await response.text();
  let result;
  try { result = raw ? JSON.parse(raw) : undefined; } catch { result = undefined; }
  if (!response.ok) {
    const error = new Error(result?.message || 'The request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export function parseJson(value) {
  try { return JSON.parse(value) || {}; } catch { return {}; }
}

export function values(form) {
  return Object.fromEntries(new FormData(form));
}
