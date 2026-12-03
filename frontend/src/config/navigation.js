// Sidebar menus, mobile tab bars and role cards for each dashboard.
// `mobile: true` items also appear in the bottom tab bar on phones (max 5).

export const NAVIGATION = {
  admin: {
    home: '/admin/dashboard',
    section: 'Manage',
    nav: [
      { to: '/admin/dashboard', label: 'Overview', icon: 'grid', mobile: true },
      { to: '/admin/patients', label: 'Patients', icon: 'users', mobile: true },
      { to: '/admin/doctors', label: 'Doctors', icon: 'stethoscope', mobile: true },
    ],
    card: {
      icon: 'shield',
      title: 'Super Admin',
      text: 'You manage doctor accounts and patient assignments. Medical records stay with doctors and patients.',
    },
    subtitle: (u) => u?.email,
  },

  doctor: {
    home: '/doctor/dashboard',
    section: 'Clinical',
    nav: [
      { to: '/doctor/dashboard', label: 'Overview', icon: 'grid', mobile: true },
      { to: '/doctor/patients', label: 'My patients', icon: 'users', mobile: true },
      { to: '/doctor/prescriptions', label: 'Prescriptions', icon: 'pill', mobile: true, badgeKey: 'drafts' },
      { to: '/doctor/documents', label: 'Documents', icon: 'fileText', mobile: true },
      { to: '/doctor/profile', label: 'My profile', icon: 'user', mobile: true },
    ],
    card: {
      icon: 'sparkles',
      title: 'AI assists, you decide',
      text: 'AI drafts and risk flags are suggestions. Nothing reaches a patient until you approve it.',
    },
    subtitle: (u) =>
      [u?.profile?.specialty, u?.profile?.nmc_number && `NMC ${u.profile.nmc_number}`].filter(Boolean).join(' · ') ||
      u?.email,
    namePrefix: 'Dr. ',
  },

  patient: {
    home: '/patient/dashboard',
    section: 'My health',
    nav: [
      { to: '/patient/dashboard', label: 'Overview', icon: 'grid', mobile: true },
      { to: '/patient/records', label: 'My records', icon: 'fileText', mobile: true },
      { to: '/patient/timeline', label: 'Timeline', icon: 'timeline' },
      { to: '/patient/vitals', label: 'Vitals', icon: 'activity', mobile: true },
      { to: '/patient/prescriptions', label: 'Prescriptions', icon: 'pill', mobile: true },
      { to: '/patient/profile', label: 'Profile', icon: 'user', mobile: true },
    ],
    card: {
      icon: 'lock',
      title: 'Your records are private',
      text: 'Only you and your assigned doctor can see your documents and prescriptions.',
    },
    subtitle: (u) => (u?.profile?.patient_code ? `Patient ID ${u.profile.patient_code}` : u?.email),
  },
}
