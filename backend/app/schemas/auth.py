from pydantic import BaseModel, ConfigDict, EmailStr


class GoogleSignInRequest(BaseModel):
    credential: str


class GoogleSignInResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    access_token: str
    token_type: str = "bearer"


class AuthConfigResponse(BaseModel):
    google_client_id: str


class VerifiedGoogleIdentity(BaseModel):
    sub: str
    email: EmailStr
    email_verified: bool
    name: str | None = None
