import pytest


@pytest.mark.asyncio
async def test_sdr_courses_memory_and_analytics(client):
    reg = await client.post(
        '/api/auth/register',
        json={'email': 'sdr2@example.com', 'password': 'StrongPassword123!', 'full_name': 'Academy User'},
    )
    headers = {'Authorization': f"Bearer {reg.json()['access_token']}"}

    courses = await client.get('/api/sdr/courses', headers=headers)
    assert courses.status_code == 200
    assert len(courses.json()) == 20

    mem = await client.post(
        '/api/memory',
        headers=headers,
        json={
            'category': 'goal',
            'memory_key': 'monthly_quota',
            'content': 'Book 25 qualified SaaS demos this month.',
            'is_approved': True,
        },
    )
    assert mem.status_code == 201

    analytics = await client.get('/api/analytics/dashboard', headers=headers)
    assert analytics.status_code == 200
    assert analytics.json()['total_leads'] == 0
