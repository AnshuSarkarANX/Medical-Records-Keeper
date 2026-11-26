from fastapi import APIRouter

from app.api import health
from app.modules.auth.router import router as auth_router
from app.modules.clinical.router import router as clinical_router
from app.modules.consent.router import router as consent_router
from app.modules.organizations.router import router as organizations_router
from app.modules.patients.router import router as patients_router

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth_router)
api_router.include_router(patients_router)
api_router.include_router(organizations_router)
api_router.include_router(consent_router)
api_router.include_router(clinical_router)
