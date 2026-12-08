import pytest


async def _get_token(client, email='crm@example.com'):
    res = await client.post(
        '/api/auth/register',
        json={'email': email, 'password': 'StrongPassword123!', 'full_name': 'CRM User'},
    )
    return res.json()['access_token']


@pytest.mark.asyncio
async def test_leads_duplicate_detection_and_tasks(client):
    token = await _get_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    lead_res = await client.post(
        '/api/leads',
        headers=headers,
        json={
            'customer_name': 'Rahul Sharma',
            'company_name': 'FinStack',
            'email': 'rahul@finstack.io',
            'status': 'new',
        },
    )
    assert lead_res.status_code == 201

    dup_res = await client.post(
        '/api/leads',
        headers=headers,
        json={
            'customer_name': 'Rahul Duplicate',
            'company_name': 'FinStack',
            'email': 'rahul@finstack.io',
        },
    )
    assert dup_res.status_code == 409

    task_res = await client.post(
        '/api/tasks',
        headers=headers,
        json={'title': 'Follow up with Rahul', 'due_date': '2026-12-09', 'priority': 'high'},
    )
    assert task_res.status_code == 201
    task_id = task_res.json()['id']

    patch_res = await client.patch(
        f'/api/tasks/{task_id}', headers=headers, json={'completed': True}
    )
    assert patch_res.status_code == 200
    assert patch_res.json()['completed'] is True
