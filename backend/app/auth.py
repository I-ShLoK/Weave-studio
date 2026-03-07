from fastapi import Header, HTTPException, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
import os, httpx

def _get_env():
    return os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_ANON_KEY", "")

def _is_dev() -> bool:
    return os.getenv("ENVIRONMENT", "production").lower() in ("dev", "development", "local")


async def get_current_user_dev(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
) -> User:
    SUPABASE_URL, _ = _get_env()

    # Dev mode only: allow no-auth with a persistent dev user
    if _is_dev() and (not SUPABASE_URL or not authorization):
        mock_id = "00000000-0000-0000-0000-000000000001"
        user = db.query(User).filter(User.id == mock_id).first()
        if not user:
            user = User(id=mock_id, email="dev@storyweaver.local", name="Dev User")
            db.add(user); db.commit(); db.refresh(user)
        return user

    # Production (or dev with token): verify with Supabase
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")

    token = authorization.replace("Bearer ", "")
    SUPABASE_URL, SUPABASE_ANON_KEY = _get_env()

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"Authorization": f"Bearer {token}", "apikey": SUPABASE_ANON_KEY}
        )

    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    user_data = resp.json()
    supabase_id = user_data.get("id")
    if not supabase_id:
        raise HTTPException(status_code=401, detail="No user ID in token")

    user = db.query(User).filter(User.id == supabase_id).first()
    if not user:
        user = User(
            id=supabase_id,
            email=user_data.get("email", ""),
            name=user_data.get("user_metadata", {}).get("full_name"),
            avatar_url=user_data.get("user_metadata", {}).get("avatar_url"),
        )
        db.add(user); db.commit(); db.refresh(user)
    else:
        changed = False
        new_name = user_data.get("user_metadata", {}).get("full_name")
        new_avatar = user_data.get("user_metadata", {}).get("avatar_url")
        if new_name and user.name != new_name: user.name = new_name; changed = True
        if new_avatar and user.avatar_url != new_avatar: user.avatar_url = new_avatar; changed = True
        if changed: db.commit(); db.refresh(user)

    return user
