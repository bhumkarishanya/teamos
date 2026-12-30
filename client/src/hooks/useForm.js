import { useState } from 'react';

/** Form values, field errors from the API, and a submit wrapper that shows both. */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name, value) => { setValues((v) => ({ ...v, [name]: value })); setErrors((e) => ({ ...e, [name]: undefined })); };
  const bind = (name) => ({ id: `f-${name}`, name, value: values[name] ?? '', error: errors[name], onChange: (e) => set(name, e.target.value) });
  const submit = (fn) => async (e) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setErrors({}); setFormError('');
    try { await fn(values); } catch (err) {
      setErrors(err.fields || {});
      // Fields the form does not draw still need to be reported somewhere.
      const shown = Object.keys(err.fields || {}).some((k) => k in values);
      if (!shown) setFormError(err.message);
    } finally { setBusy(false); }
  };
  return { values, setValues, set, bind, errors, formError, setFormError, busy, submit };
}
