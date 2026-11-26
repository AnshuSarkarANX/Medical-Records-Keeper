export type MedicalHistory = {
  allergies: string[];
  conditions: string[];
  lifelong_diseases: string[];
  past_records: string | null;
};

export type PatientProfile = {
  id: string;
  phone: string;
  email: string | null;
  full_name: string | null;
  date_of_birth: string | null;
  sex: string | null;
  blood_group: string | null;
  medical_history: MedicalHistory;
  phone_verified_at: string | null;
  profile_completed_at: string | null;
  onboarding_required: boolean;
};

export type AuthResponse = {
  actor_type: "patient" | "staff";
  patient: {
    id: string;
    phone: string;
    email: string | null;
    full_name: string | null;
    date_of_birth: string | null;
    sex: string | null;
    blood_group: string | null;
    onboarding_required: boolean;
  } | null;
  staff: {
    id: string;
    full_name: string | null;
    role: string;
    organization: { id: string; name: string; type: string } | null;
  } | null;
  session_expires_at: string;
};

export type OtpRequestResponse = {
  message: string;
  expires_in: number;
  demo_code: string | null;
};

export type Organization = {
  id: string;
  name: string;
  type: "clinic" | "hospital" | "diagnostic_center" | string;
  owner_phone: string;
  is_verified: boolean;
  created_at: string;
};

export type StaffMember = {
  id: string;
  full_name: string | null;
  phone: string;
  role: "org_admin" | "doctor" | "reception" | "lab_tech" | string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
};

export type ProviderSignupResponse = {
  organization: Organization;
  staff: StaffMember;
  session_expires_at: string;
};

export type PatientBrief = {
  id: string;
  phone: string;
  full_name: string | null;
};

export type OrganizationBrief = {
  id: string;
  name: string;
  type: string;
};

export type ConsentRequest = {
  id: string;
  patient?: PatientBrief;
  organization?: OrganizationBrief;
  channels: string[];
  duration_minutes: number;
  status: "pending" | "approved" | "denied" | "expired" | "cancelled";
  created_at: string;
  code_sent_at: string | null;
  code_expires_at: string;
  approved_at: string | null;
  demo_code?: string | null;
};

export type AccessGrant = {
  id: string;
  patient?: PatientBrief;
  organization?: OrganizationBrief;
  scopes: string[];
  starts_at: string;
  expires_at: string;
  revoked_at: string | null;
  is_active: boolean;
  created_at: string;
};

export type ConsentOptions = {
  organization_type: string;
  durations: { minutes: number; label: string }[];
};

export type ProviderPatient = {
  patient: PatientProfile;
  grant: {
    id: string;
    scopes: string[];
    starts_at: string;
    expires_at: string;
  };
};

export type Visit = {
  id: string;
  patient_id: string;
  organization_id: string;
  doctor_staff_id: string | null;
  visited_at: string;
  chief_complaint: string | null;
  vitals: Record<string, unknown>;
  diagnosis: string | null;
  notes: string | null;
  status: string;
  created_at: string;
};

export type Prescription = {
  id: string;
  patient_id: string;
  visit_id: string;
  organization_id: string;
  doctor_staff_id: string | null;
  diagnosis: string | null;
  content: Record<string, unknown>;
  notes: string | null;
  status: string;
  verification_code: string | null;
  issued_at: string | null;
  printed_at: string | null;
  created_at: string;
  doctor: {
    id: string;
    full_name: string | null;
    role: string;
    phone: string;
  } | null;
  clinic: {
    id: string;
    name: string;
    type: string;
    phone: string | null;
    address: string | null;
    license_number: string | null;
  } | null;
  patient: {
    id: string;
    full_name: string | null;
    phone: string;
    date_of_birth: string | null;
    age: number | null;
    sex: string | null;
    blood_group: string | null;
  } | null;
};
