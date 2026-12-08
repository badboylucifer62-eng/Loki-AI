import pytest


@pytest.mark.asyncio
async def test_register_login_and_me(client):
    reg = await client.post(
        '/api/auth/register',
        json={
            'email': 'sdr@example.com',
            'password': 'StrongPassword123!',
            'full_name': 'Loki Tester',
        },
    )
    assert reg.status_code == 201
    token = reg.json()['access_token']

    me = await client.get('/api/auth/me', headers={'Authorization': f'Bearer {token}'})
    assert me.status_code == 200
    assert me.json()['email'] == 'sdr@example.com'

    unauth = await client.get('/api/auth/me')
    assert unauth.status_code == 401
