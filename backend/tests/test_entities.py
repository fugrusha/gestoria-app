def _auth_headers(client, email="freelancer@example.com", password="s3cret-pass"):
    client.post("/api/v1/auth/register", json={"email": email, "password": password})
    login_response = client.post("/api/v1/auth/login", data={"username": email, "password": password})
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_register_and_login(client):
    register_response = client.post(
        "/api/v1/auth/register",
        json={"email": "new@example.com", "password": "s3cret-pass"},
    )
    assert register_response.status_code == 201

    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "new@example.com", "password": "s3cret-pass"},
    )
    assert login_response.status_code == 200
    assert "access_token" in login_response.json()


def test_create_and_list_entity(client):
    headers = _auth_headers(client)

    create_response = client.post(
        "/api/v1/entities",
        json={"name": "Mi actividad", "nif": "12345678Z", "cnae_code": "6210"},
        headers=headers,
    )
    assert create_response.status_code == 201
    entity_id = create_response.json()["id"]

    list_response = client.get("/api/v1/entities", headers=headers)
    assert list_response.status_code == 200
    assert [entity["id"] for entity in list_response.json()] == [entity_id]


def test_entity_isolation_between_users(client):
    owner_headers = _auth_headers(client, email="owner@example.com")
    other_headers = _auth_headers(client, email="other@example.com")

    create_response = client.post(
        "/api/v1/entities",
        json={"name": "Owner activity", "nif": "11111111A"},
        headers=owner_headers,
    )
    entity_id = create_response.json()["id"]

    other_response = client.get(f"/api/v1/entities/{entity_id}", headers=other_headers)
    assert other_response.status_code == 404


def test_income_and_expense_feed_modelo_130(client):
    headers = _auth_headers(client)
    entity_id = client.post(
        "/api/v1/entities",
        json={"name": "Mi actividad", "nif": "12345678Z"},
        headers=headers,
    ).json()["id"]

    client.post(
        f"/api/v1/entities/{entity_id}/incomes",
        json={
            "invoice_number": "2026-001",
            "issue_date": "2026-02-01",
            "client_name": "Acme Corp",
            "base_amount": "1000.00",
        },
        headers=headers,
    )
    client.post(
        f"/api/v1/entities/{entity_id}/expenses",
        json={
            "category": "software_y_suscripciones",
            "provider_name": "Cloud Inc",
            "expense_date": "2026-02-10",
            "base_amount": "100.00",
        },
        headers=headers,
    )

    report = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-130",
        params={"year": 2026, "quarter": 1},
        headers=headers,
    ).json()

    assert report["ingresos_computables"] == "1000.00"
    assert report["gastos_deducibles"] == "100.00"
    assert report["rendimiento_neto"] == "900.00"
    assert report["deduccion_dificil_justificacion"] == "45.00"
    assert report["base_pago_fraccionado"] == "855.00"
    assert report["pago_fraccionado"] == "171.00"
    assert report["retenciones_soportadas"] == "150.00"
    assert report["pagos_trimestres_anteriores"] == "0.00"
    assert report["a_ingresar"] == "21.00"
