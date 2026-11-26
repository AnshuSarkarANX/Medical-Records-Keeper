from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Organization, Staff
from tests.helpers import (
    login_patient,
    request_code,
    request_org_code,
    signup_org,
    verify_code,
)

AUTH_API = "/api/v1/auth"
ORG_API = "/api/v1/organizations"


async def test_org_signup_flow(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    phone = "919876550001"
    code = await request_org_code(client, phone)
    wrong = "000000" if code != "000000" else "111111"

    failed = await signup_org(client, phone, code=wrong)
    assert failed.status_code == 400
    assert failed.json()["code"] == "otp_invalid"
    assert await db_session.scalar(select(func.count()).select_from(Organization)) == 0

    response = await signup_org(client, phone, code=code)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["organization"]["name"] == "Demo Clinic"
    assert body["organization"]["type"] == "clinic"
    assert body["organization"]["owner_phone"] == phone
    assert body["staff"]["role"] == "org_admin"
    assert body["staff"]["phone"] == phone

    me = await client.get(f"{AUTH_API}/me")
    assert me.status_code == 200
    assert me.json()["staff"]["organization"]["name"] == "Demo Clinic"

    organization = await client.get(f"{ORG_API}/me")
    assert organization.status_code == 200
    assert organization.json()["id"] == body["organization"]["id"]

    staff_list = await client.get(f"{ORG_API}/me/staff")
    assert staff_list.status_code == 200
    assert [member["phone"] for member in staff_list.json()] == [phone]


async def test_org_signup_rejects_existing_staff_phone(client: AsyncClient) -> None:
    phone = "919876550002"
    response = await signup_org(client, phone)
    assert response.status_code == 200

    duplicate = await client.post(
        f"{AUTH_API}/otp/request",
        json={"phone": phone, "purpose": "org_signup"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == "phone_in_use"


async def test_org_admin_can_add_staff_and_doctor_cannot(client: AsyncClient) -> None:
    owner_phone = "919876550010"
    doctor_phone = "919876550011"

    assert (await signup_org(client, owner_phone)).status_code == 200

    created = await client.post(
        f"{ORG_API}/me/staff",
        json={"phone": doctor_phone, "full_name": "Dr Demo", "role": "doctor"},
    )
    assert created.status_code == 201, created.text
    assert created.json()["role"] == "doctor"

    listing = await client.get(f"{ORG_API}/me/staff")
    assert listing.status_code == 200
    assert {member["phone"] for member in listing.json()} == {owner_phone, doctor_phone}

    await client.post(f"{AUTH_API}/logout")

    code = await request_code(client, doctor_phone, purpose="staff_login")
    login = await verify_code(client, doctor_phone, code, purpose="staff_login")
    assert login.status_code == 200, login.text
    assert login.json()["staff"]["role"] == "doctor"

    forbidden = await client.post(
        f"{ORG_API}/me/staff",
        json={"phone": "919876550012", "full_name": "Reception", "role": "reception"},
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["code"] == "role_required"

    assert (await client.get(f"{ORG_API}/me/staff")).status_code == 200


async def test_org_staff_list_is_scoped_to_organization(client: AsyncClient) -> None:
    first_owner = "919876550020"
    first_doctor = "919876550021"
    second_owner = "919876550022"

    assert (await signup_org(client, first_owner, name="First Clinic")).status_code == 200
    added = await client.post(
        f"{ORG_API}/me/staff",
        json={"phone": first_doctor, "full_name": "First Doctor", "role": "doctor"},
    )
    assert added.status_code == 201
    await client.post(f"{AUTH_API}/logout")

    assert (
        await signup_org(
            client,
            second_owner,
            name="Second Hospital",
            org_type="hospital",
        )
    ).status_code == 200

    second_list = await client.get(f"{ORG_API}/me/staff")
    assert second_list.status_code == 200
    assert [member["phone"] for member in second_list.json()] == [second_owner]

    await client.post(f"{AUTH_API}/logout")
    code = await request_code(client, first_doctor, purpose="staff_login")
    assert (await verify_code(client, first_doctor, code, purpose="staff_login")).status_code == 200

    first_list = await client.get(f"{ORG_API}/me/staff")
    assert first_list.status_code == 200
    assert {member["phone"] for member in first_list.json()} == {first_owner, first_doctor}
    assert (await client.get(f"{ORG_API}/me")).json()["name"] == "First Clinic"


async def test_patient_cannot_access_provider_endpoints(client: AsyncClient) -> None:
    await login_patient(client, "919876550030")

    response = await client.get(f"{ORG_API}/me")
    assert response.status_code == 403
    assert response.json()["code"] == "staff_required"


async def test_org_signup_invalid_type_rejected(client: AsyncClient) -> None:
    response = await client.post(
        f"{ORG_API}/signup",
        json={
            "name": "Bad Org",
            "type": "pharmacy",
            "owner_phone": "919876550040",
            "owner_full_name": "Owner",
            "code": "123456",
        },
    )
    assert response.status_code == 422


async def test_org_signup_duplicate_staff_phone_race(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    phone = "919876550050"
    code = await request_org_code(client, phone)

    organization = Organization(name="Existing Clinic", type="clinic", owner_phone=phone)
    db_session.add(organization)
    await db_session.flush()
    db_session.add(
        Staff(
            organization_id=organization.id,
            phone=phone,
            full_name="Existing Owner",
            role="org_admin",
        )
    )
    await db_session.commit()

    response = await signup_org(client, phone, code=code)
    assert response.status_code == 409
    assert response.json()["code"] == "phone_in_use"
