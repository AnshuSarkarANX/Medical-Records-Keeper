import { expect, type APIRequestContext } from "@playwright/test";

let sequence = 0;

export function uniquePhone(): string {
  sequence += 1;
  return `9198${Date.now().toString().slice(-8)}${sequence.toString().padStart(2, "0")}`;
}

export async function otpLogin(
  api: APIRequestContext,
  phone: string,
  purpose: "patient_login" | "staff_login" | "org_signup",
): Promise<void> {
  const request = await api.post("/api/v1/auth/otp/request", {
    data: { phone, purpose },
  });
  expect(request.ok(), `OTP request failed for ${phone}`).toBeTruthy();
  const { demo_code } = await request.json();

  // org_signup codes are consumed by /organizations/signup, not /otp/verify.
  if (purpose === "org_signup") return;

  const verify = await api.post("/api/v1/auth/otp/verify", {
    data: { phone, purpose, code: demo_code },
  });
  expect(verify.ok(), `OTP verify failed for ${phone}`).toBeTruthy();
}

export function profilePayload(name: string) {
  return {
    full_name: name,
    date_of_birth: "1990-01-01",
    sex: "male",
    blood_group: "O+",
    email: null,
    medical_history: {
      allergies: ["Penicillin"],
      conditions: [],
      lifelong_diseases: [],
      past_records: "E2E demo record",
    },
  };
}

export async function createPatient(
  api: APIRequestContext,
  name = "E2E Patient",
): Promise<{ phone: string; id: string; name: string }> {
  const phone = uniquePhone();
  await otpLogin(api, phone, "patient_login");
  const response = await api.put("/api/v1/patients/me", { data: profilePayload(name) });
  expect(response.ok()).toBeTruthy();
  const profile = await response.json();
  return { phone, id: profile.id, name };
}

export async function signupOrganization(
  api: APIRequestContext,
  type: "clinic" | "hospital" | "diagnostic_center" = "clinic",
): Promise<{ ownerPhone: string; orgId: string; orgName: string }> {
  const ownerPhone = uniquePhone();
  const request = await api.post("/api/v1/auth/otp/request", {
    data: { phone: ownerPhone, purpose: "org_signup" },
  });
  expect(request.ok()).toBeTruthy();
  const { demo_code } = await request.json();

  const response = await api.post("/api/v1/organizations/signup", {
    data: {
      name: `E2E ${type} Org`,
      type,
      owner_phone: ownerPhone,
      owner_full_name: "E2E Owner",
      code: demo_code,
    },
  });
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  return { ownerPhone, orgId: body.organization.id, orgName: body.organization.name };
}

export async function addStaff(
  api: APIRequestContext,
  role: "doctor" | "reception" | "lab_tech" | "org_admin",
  name: string,
): Promise<string> {
  const phone = uniquePhone();
  const response = await api.post("/api/v1/organizations/me/staff", {
    data: { phone, full_name: name, role },
  });
  expect(response.ok(), `Add ${role} failed`).toBeTruthy();
  return phone;
}

export async function createConsentRequest(
  api: APIRequestContext,
  patientPhone: string,
): Promise<{ id: string; demo_code: string; patientId: string }> {
  const response = await api.post("/api/v1/consent/requests", {
    data: { patient_phone: patientPhone, channels: ["sms"], duration_minutes: 120 },
  });
  expect(response.ok()).toBeTruthy();
  const request = await response.json();
  return { id: request.id, demo_code: request.demo_code, patientId: request.patient.id };
}

export async function createVerifiedGrant(
  api: APIRequestContext,
  patientPhone: string,
): Promise<{ requestId: string; grantId: string; demoCode: string; patientId: string }> {
  const request = await createConsentRequest(api, patientPhone);

  const verify = await api.post(`/api/v1/consent/requests/${request.id}/verify`, {
    data: { code: request.demo_code },
  });
  expect(verify.ok()).toBeTruthy();
  const grant = await verify.json();
  return {
    requestId: request.id,
    grantId: grant.id,
    demoCode: request.demo_code,
    patientId: request.patientId,
  };
}
