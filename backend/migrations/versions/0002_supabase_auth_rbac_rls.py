"""supabase auth, rbac, and rls

Revision ID: 0002_supabase_auth_rbac_rls
Revises: 0001_initial_tables
Create Date: 2026-12-30 13:45:00

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_supabase_auth_rbac_rls"
down_revision: str | None = "0001_initial_tables"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("supabase_uid", sa.String(), nullable=True))
    op.add_column(
        "users",
        sa.Column("role", sa.String(), nullable=False, server_default="user"),
    )
    op.alter_column("users", "password_hash", existing_type=sa.String(), nullable=True)
    op.create_index(op.f("ix_users_supabase_uid"), "users", ["supabase_uid"], unique=True)

    # Enable Row Level Security (RLS) on PostgreSQL
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE users ENABLE ROW LEVEL SECURITY;")
        op.execute("ALTER TABLE votes ENABLE ROW LEVEL SECURITY;")
        op.execute(
            """
            CREATE POLICY users_select_own ON users
            FOR SELECT
            USING (
                supabase_uid = auth.uid()::text
                OR current_setting('role', true) IN ('postgres', 'service_role')
            );
            """
        )
        op.execute(
            """
            CREATE POLICY votes_select_own ON votes
            FOR SELECT
            USING (
                user_id IN (SELECT id FROM users WHERE supabase_uid = auth.uid()::text)
                OR current_setting('role', true) IN ('postgres', 'service_role')
            );
            """
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("DROP POLICY IF EXISTS votes_select_own ON votes;")
        op.execute("DROP POLICY IF EXISTS users_select_own ON users;")
        op.execute("ALTER TABLE votes DISABLE ROW LEVEL SECURITY;")
        op.execute("ALTER TABLE users DISABLE ROW LEVEL SECURITY;")

    op.drop_index(op.f("ix_users_supabase_uid"), table_name="users")
    op.alter_column("users", "password_hash", existing_type=sa.String(), nullable=False)
    op.drop_column("users", "role")
    op.drop_column("users", "supabase_uid")
