from fastapi import APIRouter
from pydantic import BaseModel
import uuid

router = APIRouter()

class LoginRequest(BaseModel):
    username: str | None = None
    email: str | None = None
    password: str

@router.post("/login")
async def login(request: LoginRequest):
    return {
        "access": "mock-access-token",
        "refresh": "mock-refresh-token",
        "user": {
            "id": 1,
            "email": request.email or "user@example.com",
            "username": request.username or "user"
        }
    }

@router.post("/signup/")
async def signup(request: dict):
    return {"message": "User created successfully", "id": 1}

@router.post("/token/refresh/")
async def refresh_token(request: dict):
    return {"access": "new-mock-access-token"}

@router.get("/token-use")
async def token_use():
    return {"valid": True}

@router.get("/history/")
async def history():
    return {"data": []}

@router.post("/historycreate/")
async def history_create(request: dict):
    return {"status": "success", "history_id": request.get("history_id") or str(uuid.uuid4())}
