def auth_headers(client, email="freelancer@example.com", password="s3cret-pass"):
    client.post("/api/v1/auth/register", json={"email": email, "password": password})
    login_response = client.post("/api/v1/auth/login", data={"username": email, "password": password})
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def create_entity(client, headers, name="Mi actividad", nif="12345678Z"):
    response = client.post("/api/v1/entities", json={"name": name, "nif": nif}, headers=headers)
    return response.json()["id"]
