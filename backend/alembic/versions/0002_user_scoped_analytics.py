"""Scope analytics records to their owner."""

from alembic import op
import sqlalchemy as sa


revision = "0002_user_scoped_analytics"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("dataconnection", sa.Column("user_id", sa.Integer(), nullable=True))
    op.add_column("insightalert", sa.Column("user_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_dataconnection_user", "dataconnection", "usuario", ["user_id"], ["id"])
    op.create_foreign_key("fk_insightalert_user", "insightalert", "usuario", ["user_id"], ["id"])
    op.execute("UPDATE dataconnection SET user_id = (SELECT id FROM usuario ORDER BY id LIMIT 1) WHERE user_id IS NULL")
    op.execute("UPDATE insightalert SET user_id = (SELECT id FROM usuario ORDER BY id LIMIT 1) WHERE user_id IS NULL")
    op.alter_column("dataconnection", "user_id", nullable=False)
    op.alter_column("insightalert", "user_id", nullable=False)


def downgrade() -> None:
    op.drop_constraint("fk_insightalert_user", "insightalert", type_="foreignkey")
    op.drop_constraint("fk_dataconnection_user", "dataconnection", type_="foreignkey")
    op.drop_column("insightalert", "user_id")
    op.drop_column("dataconnection", "user_id")
