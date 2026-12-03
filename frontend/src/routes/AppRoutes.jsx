import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'
import DashboardLayout from '../layouts/DashboardLayout'

// Public
import Home from '../pages/landing/Home'
import Login from '../pages/auth/Login'
import Signup from '../pages/auth/Signup'
import VerifyEmail from '../pages/auth/VerifyEmail'
import ForgotPassword from '../pages/auth/ForgotPassword'

// Super Admin
import AdminOverview from '../pages/admin/Overview'
import AdminPatients from '../pages/admin/Patients'
import AdminDoctors from '../pages/admin/Doctors'

// Doctor
import DoctorOverview from '../pages/doctor/Overview'
import DoctorPatients from '../pages/doctor/Patients'
import DoctorPatientDetail from '../pages/doctor/PatientDetail'
import DoctorPrescriptions from '../pages/doctor/Prescriptions'
import DoctorDocuments from '../pages/doctor/Documents'
import DoctorProfile from '../pages/doctor/Profile'

// Patient
import PatientOverview from '../pages/patient/Overview'
import PatientRecords from '../pages/patient/Records'
import PatientTimeline from '../pages/patient/Timeline'
import PatientVitals from '../pages/patient/Vitals'
import PatientPrescriptions from '../pages/patient/Prescriptions'
import PatientProfile from '../pages/patient/Profile'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      <Route element={<ProtectedRoute role="admin" />}>
        <Route path="/admin" element={<DashboardLayout role="admin" />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminOverview />} />
          <Route path="patients" element={<AdminPatients />} />
          <Route path="doctors" element={<AdminDoctors />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="doctor" />}>
        <Route path="/doctor" element={<DashboardLayout role="doctor" />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DoctorOverview />} />
          <Route path="patients" element={<DoctorPatients />} />
          <Route path="patients/:id" element={<DoctorPatientDetail />} />
          <Route path="prescriptions" element={<DoctorPrescriptions />} />
          <Route path="documents" element={<DoctorDocuments />} />
          <Route path="profile" element={<DoctorProfile />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="patient" />}>
        <Route path="/patient" element={<DashboardLayout role="patient" />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<PatientOverview />} />
          <Route path="records" element={<PatientRecords />} />
          <Route path="timeline" element={<PatientTimeline />} />
          <Route path="vitals" element={<PatientVitals />} />
          <Route path="prescriptions" element={<PatientPrescriptions />} />
          <Route path="profile" element={<PatientProfile />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
