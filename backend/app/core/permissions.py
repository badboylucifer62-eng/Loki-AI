from fastapi import HTTPException, status


def assert_owner(resource_user_id: str, current_user_id: str, resource_name: str = 'resource') -> None:
    if resource_user_id != current_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f'You do not have permission to access this {resource_name}.',
        )
