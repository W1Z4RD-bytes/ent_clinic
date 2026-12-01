import { useEffect, useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { staffApi } from './session.js';

// Find an existing patient by name, file number or phone, or enter a new one.
// value: { patient, isNew, newPatient }
export const EMPTY_PICK = { patient: null, isNew: false, newPatient: { name: '', fileNumber: '', phone: '' } };

export const pickToBody = (v) => (v.patient ? { patientId: v.patient._id } : { patient: v.newPatient });

export default function PatientPicker({ value, onChange, onChosen }) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState([]);
  const { patient, isNew, newPatient } = value;

  useEffect(() => {
    if (patient || isNew || query.trim().length < 2) { setMatches([]); return undefined; }
    const t = setTimeout(() => {
      staffApi(`/patients?q=${encodeURIComponent(query.trim())}`).then(setMatches).catch(() => setMatches([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, patient, isNew]);

  const setNew = (k) => (e) => onChange({ ...value, newPatient: { ...newPatient, [k]: e.target.value } });

  if (patient) {
    return (
      <p className="chosen">
        <strong>{patient.name}</strong>{patient.fileNumber && <span className="muted"> · File {patient.fileNumber}</span>}
        {' '}<button type="button" className="link-btn" onClick={() => onChange(EMPTY_PICK)}>Change</button>
      </p>
    );
  }

  if (isNew) {
    return (
      <fieldset className="form-grid">
        <legend>New patient <button type="button" className="link-btn" onClick={() => onChange(EMPTY_PICK)}>Search instead</button></legend>
        <FormField label="Full name" name="np-name" value={newPatient.name} onChange={setNew('name')} required />
        <FormField label="File number" name="np-file" value={newPatient.fileNumber} onChange={setNew('fileNumber')} />
        <FormField label="Phone" name="np-phone" type="tel" value={newPatient.phone} onChange={setNew('phone')} />
      </fieldset>
    );
  }

  return (
    <div className="patient-search">
      <FormField label="Find the patient (name, file number or phone)" name="patient-search" value={query}
        onChange={(e) => setQuery(e.target.value)} autoComplete="off" autoFocus />
      {matches.length > 0 && (
        <ul className="match-list">
          {matches.map((p) => (
            <li key={p._id}>
              <button type="button" onClick={() => { onChange({ ...EMPTY_PICK, patient: p }); onChosen?.(p); }}>
                <strong>{p.name}</strong>
                <span className="muted small">{[p.fileNumber && `File ${p.fileNumber}`, p.phone, p.medicalAidName].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-ghost"
        onClick={() => onChange({ ...EMPTY_PICK, isNew: true, newPatient: { ...EMPTY_PICK.newPatient, name: query.trim() } })}>
        New patient
      </button>
    </div>
  );
}
