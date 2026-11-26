from __future__ import annotations

from httpx import AsyncClient

AUTH_API = "/api/v1/auth"
ORG_API = "/api/v1/organizations"
PATIENTS_API = "/api/v1/patients"


async def request_code(
    client: AsyncClient,
    phone: str,
    purpose: str = "patient_login",
) -> str:
    response = await client.post(
        f"{AUTH_API}/otp/request",
        json={"phone": phone, "purpose": purpose},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["demo_code"] is not None
    return body["demo_code"]


async def verify_code(
    client: AsyncClient,
    phone: str,
    code: str,
    purpose: str = "patient_login",
):
    return await client.post(
        f"{AUTH_API}/otp/verify",
        json={"phone": phone, "purpose": purpose, "code": code},
    )


async def login_patient(client: AsyncClient, phone: str) -> dict:
    code = await request_code(client, phone)
    response = await verify_code(client, phone, code)
    assert response.status_code == 200, response.text
    return response.json()


async def login_staff(client: AsyncClient, phone: str) -> dict:
    code = await request_code(client, phone, purpose="staff_login")
    response = await verify_code(client, phone, code, purpose="staff_login")
    assert response.status_code == 200, response.text
    return response.json()


async def request_org_code(client: AsyncClient, phone: str) -> str:
    return await request_code(client, phone, purpose="org_signup")


async def signup_org(
    client: AsyncClient,
    phone: str,
    *,
    name: str = "Demo Clinic",
    org_type: str = "clinic",
    owner_full_name: str | None = "Demo Owner",
    code: str | None = None,
):
    if code is None:
        code = await request_org_code(client, phone)
    return await client.post(
        f"{ORG_API}/signup",
        json={
            "name": name,
            "type": org_type,
            "owner_phone": phone,
            "owner_full_name": owner_full_name,
            "code": code,
        },
    )


async def create_patient_with_profile(client: AsyncClient, phone: str, name: str) -> dict:
    await login_patient(client, phone)
    response = await client.put(f"{PATIENTS_API}/me", json=profile_payload(full_name=name))
    assert response.status_code == 200, response.text
    return response.json()


def profile_payload(**overrides) -> dict:
    payload = {
        "full_name": "Test Patient",
        "date_of_birth": "1990-01-01",
        "sex": "male",
        "blood_group": "O+",
        "email": None,
        "medical_history": {
            "allergies": ["Penicillin"],
            "conditions": ["Diabetes"],
            "lifelong_diseases": ["Diabetes"],
            "past_records": "Appendix removed in 2015",
        },
    }
    payload.update(overrides)
    return payload
