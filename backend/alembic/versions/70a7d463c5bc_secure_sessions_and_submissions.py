"""Version sessions, retire legacy OTPs and deduplicate post submissions."""
from alembic import op
import sqlalchemy as sa

revision = "70a7d463c5bc"
down_revision = "1d0ca1de410c"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("auth_attempts",
                    sa.Column("id", sa.BigInteger(), primary_key=True),
                    sa.Column("bucket", sa.BigInteger(), nullable=False, index=True),
                    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False, index=True))
    op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("posts", sa.Column("submission_id", sa.String(36)))
    op.create_unique_constraint("uq_post_submission", "posts", ["user_id", "submission_id"])
    # Legacy challenges contain plaintext codes and cannot be reused after rollout.
    for table in ("pending_registration", "password_reset_requests"):
        op.execute(sa.text(f"DELETE FROM {table}"))
        op.alter_column(table, "otp", type_=sa.String(64))
    op.drop_index("ix_password_reset_requests_college_email", table_name="password_reset_requests")
    op.create_index("ix_password_reset_requests_college_email", "password_reset_requests", ["college_email"], unique=True)


def downgrade():
    op.drop_table("auth_attempts")
    op.drop_index("ix_password_reset_requests_college_email", table_name="password_reset_requests")
    op.create_index("ix_password_reset_requests_college_email", "password_reset_requests", ["college_email"])
    for table in ("pending_registration", "password_reset_requests"):
        op.execute(sa.text(f"DELETE FROM {table}"))
        op.alter_column(table, "otp", type_=sa.String(6))
    op.drop_constraint("uq_post_submission", "posts", type_="unique")
    op.drop_column("posts", "submission_id")
    op.drop_column("users", "session_version")
