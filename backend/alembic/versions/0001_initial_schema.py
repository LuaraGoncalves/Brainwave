"""Initial Brainwave schema.

This first migration uses the application's SQLAlchemy metadata so the local
database can be bootstrapped without generating or deleting revisions at run time.
"""

from alembic import op

from app.db.base import Base
import app.models.usuario  # noqa: F401
import app.models.chat  # noqa: F401
import app.models.message  # noqa: F401
import app.models.document  # noqa: F401
import app.models.analytics  # noqa: F401


revision = "0001_initial_schema"
down_revision = "7fba7a055828"
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
