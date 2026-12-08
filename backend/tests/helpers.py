from app.config import settings


def auth_headers(client, email="freelancer@example.com", password=None):
    del password
    settings.google_allowed_emails = [*settings.google_allowed_emails, email]
    login_response = client.post("/api/v1/auth/google", json={"credential": email})
    assert login_response.status_code == 200, login_response.text
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def create_entity(client, headers, name="Mi actividad", nif="12345678Z"):
    response = client.post("/api/v1/entities", json={"name": name, "nif": nif}, headers=headers)
    return response.json()["id"]
