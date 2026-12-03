import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../../components/auth/AuthLayout'
import PasswordStrength from '../../components/auth/PasswordStrength'
import TagInput from '../../components/common/TagInput'
import { register } from '../../services/authService'
import { BLOOD_GROUPS } from '../../utils/format'


// Local date as YYYY-MM-DD (used as the max for date of birth)
const todayISO = () => new Date().toLocaleDateString('en-CA')

const initialForm = {
  full_name: '',
  email: '',
  phone: '',
  dob: '',
  gender: '',
  blood_group: '',
  allergies: [],
  chronic_conditions: [],
  password: '',
  confirm_password: '',
  agree: false,
}

const points = [
  { icon: 'upload', text: 'Upload reports, scans and X-rays' },
  { icon: 'timeline', text: 'Your full history in one timeline' },
  { icon: 'shield', text: 'Only doctor-approved prescriptions' },
]


function validate(form) {
  const e = {}
  const today = todayISO()

  const name = form.full_name.trim().replace(/\s+/g, ' ')
  if (!name) e.full_name = 'Full name is required.'
  else if (name.length < 2) e.full_name = 'Enter your full name.'

  if (!form.email.trim()) e.email = 'Email is required.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Enter a valid email address.'

  const phone = form.phone.replace(/[\s-]/g, '')
  if (!phone) e.phone = 'Phone number is required.'
  else if (!/^(\+977)?9\d{9}$/.test(phone)) e.phone = 'Enter a valid 10-digit mobile number (e.g. 98XXXXXXXX).'

  if (!form.dob) e.dob = 'Date of birth is required.'
  else if (form.dob > today) e.dob = 'Date of birth cannot be in the future.'
  else if (form.dob < '1900-01-01') e.dob = 'Enter a valid date of birth.'

  if (!form.gender) e.gender = 'Please select an option.'

  if (!form.password) e.password = 'Password is required.'
  else if (form.password.length < 8) e.password = 'Use at least 8 characters.'
  else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))
    e.password = 'Include at least one letter and one number.'

  if (!form.confirm_password) e.confirm_password = 'Please confirm your password.'
  else if (form.confirm_password !== form.password) e.confirm_password = 'Passwords do not match.'

  if (!form.agree) e.agree = 'You must give consent to continue.'
  return e
}

function Field({ id, label, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  )
}

export default function Signup() {
  const navigate = useNavigate()
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const [today] = useState(todayISO)

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((f) => ({ ...f, [name]: type === 'checkbox' ? checked : value }))
    if (errors[name]) setErrors((errs) => ({ ...errs, [name]: undefined }))
    setFormError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const found = validate(form)
    setErrors(found)
    if (Object.keys(found).length) {
      document.getElementById(Object.keys(found)[0])?.focus()
      return
    }

    setLoading(true)
    try {
      const res = await register({
        full_name: form.full_name.trim().replace(/\s+/g, ' '),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.replace(/[\s-]/g, ''),
        dob: form.dob,
        gender: form.gender,
        blood_group: form.blood_group,
        allergies: form.allergies,
        chronic_conditions: form.chronic_conditions,
        consent_given: form.agree,
        password: form.password,
      })
      // The account is created after the emailed code is verified.
      navigate('/verify-email', { state: { email: res.email, resendIn: res.resend_in } })
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length) {
        // The API calls the consent checkbox `consent_given`.
        const { consent_given, ...rest } = err.fields
        setErrors(consent_given ? { ...rest, agree: consent_given } : rest)
      }
      setFormError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // shared props for text inputs
  const inputProps = (name) => ({
    id: name,
    name,
    value: form[name],
    onChange: handleChange,
    'aria-invalid': !!errors[name],
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    className: `input ${errors[name] ? 'input-error' : 'input-ok'}`,
  })

  return (
    <AuthLayout
      title="Join SwasthyaDrishti"
      subtitle="Create a free patient account and keep every medical record in one secure place."
      points={points}
      note="Your records are private and shared only with your doctor."
    >
    <form
        onSubmit={handleSubmit}
        noValidate
        className="flex w-full max-w-lg flex-col py-4"
      >
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Create your account</h2>
        <p className="mt-2 mb-8 text-slate-500">Free patient registration. It takes about a minute.</p>

        {formError && (
          <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
            {formError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="full_name" label="Full name" error={errors.full_name}>
              <input {...inputProps('full_name')} autoComplete="name" placeholder="Ram Bahadur Sharma" />
            </Field>
          </div>

          <div className="sm:col-span-2">
            <Field id="email" label="Email address" error={errors.email}>
              <input {...inputProps('email')} type="email" autoComplete="email" placeholder="you@example.com" />
            </Field>
          </div>

          <Field id="phone" label="Mobile number" error={errors.phone}>
            <input {...inputProps('phone')} type="tel" autoComplete="tel" inputMode="tel" placeholder="98XXXXXXXX" />
          </Field>
          <Field id="dob" label="Date of birth" error={errors.dob}>
            <input {...inputProps('dob')} type="date" min="1900-01-01" max={today} autoComplete="bday" />
          </Field>

          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium text-slate-700">Gender</legend>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { value: 'MALE', label: 'Male' },
                { value: 'FEMALE', label: 'Female' },
                { value: 'OTHER', label: 'Other' },
              ].map((g) => (
                <label
                  key={g.value}
                  className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-medium transition has-focus-visible:ring-4 has-focus-visible:ring-brand-500/15 ${
                    form.gender === g.value
                      ? 'border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600'
                      : errors.gender
                        ? 'border-rose-300 text-slate-700 hover:border-slate-400'
                        : 'border-slate-300 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <input
                    type="radio"
                    id={g.value === 'MALE' ? 'gender' : undefined}
                    name="gender"
                    value={g.value}
                    checked={form.gender === g.value}
                    onChange={handleChange}
                    className="sr-only"
                  />
                  {g.label}
                </label>
              ))}
            </div>
            {errors.gender && <p className="mt-1.5 text-xs text-rose-600">{errors.gender}</p>}
          </fieldset>

          <details className="group rounded-xl border border-slate-200 sm:col-span-2" open={Boolean(errors.blood_group || errors.allergies || errors.chronic_conditions)}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-slate-700">
              <span>
                Health details <span className="font-normal text-slate-400">(optional, you can add them later)</span>
              </span>
              <span className="text-slate-400 transition group-open:rotate-180" aria-hidden="true">▾</span>
            </summary>
            <div className="space-y-4 border-t border-slate-100 px-4 py-4">
              <Field id="blood_group" label="Blood group" error={errors.blood_group}>
                <select {...inputProps('blood_group')}>
                  <option value="">Don’t know</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field id="allergies" label="Allergies" error={errors.allergies}>
                <TagInput
                  id="allergies"
                  value={form.allergies}
                  onChange={(allergies) => setForm((f) => ({ ...f, allergies }))}
                  placeholder="Type and press Enter, e.g. Penicillin"
                />
              </Field>
              <Field id="chronic_conditions" label="Long-term conditions" error={errors.chronic_conditions}>
                <TagInput
                  id="chronic_conditions"
                  value={form.chronic_conditions}
                  onChange={(chronic_conditions) => setForm((f) => ({ ...f, chronic_conditions }))}
                  placeholder="e.g. Diabetes, Hypertension"
                />
              </Field>
            </div>
          </details>

          <div className="sm:col-span-2">
            <Field id="password" label="Password" error={errors.password}>
              <div className="relative">
                <input
                  {...inputProps('password')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  className={`${inputProps('password').className} pr-16`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded px-2 py-1 text-sm font-medium text-slate-500 hover:text-slate-900"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </Field>
            <PasswordStrength password={form.password} />
          </div>

          <div className="sm:col-span-2">
            <Field id="confirm_password" label="Confirm password" error={errors.confirm_password}>
              <input
                {...inputProps('confirm_password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your password"
              />
            </Field>
          </div>
        </div>

        <label htmlFor="agree" className="mt-6 flex cursor-pointer items-start gap-2.5 text-sm text-slate-600">
          <input
            id="agree"
            name="agree"
            type="checkbox"
            checked={form.agree}
            onChange={handleChange}
            className="mt-0.5 size-4 flex-none cursor-pointer accent-brand-600"
          />
          <span>
            I agree to the{' '}
            <a href="#" className="font-semibold text-brand-600 hover:text-brand-700">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="#" className="font-semibold text-brand-600 hover:text-brand-700">
              Privacy Policy
            </a>
            , and consent to my medical records being reviewed by my doctor.
          </span>
        </label>
        {errors.agree && <p className="mt-1.5 ml-6.5 text-xs text-rose-600">{errors.agree}</p>}

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg mt-8 w-full">
          {loading ? 'Creating account…' : 'Create account'}
        </button>

        <p className="mt-8 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            Log in
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-slate-400">Doctor accounts are created by the Super Admin.</p>
      </form>
    </AuthLayout>
  )
}
