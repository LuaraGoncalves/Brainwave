#!/bin/sh
set -e

echo "Aplicando migrations versionadas..."
alembic upgrade head

echo "Injetando seeds de dados..."
python -m app.db.seed

echo "Migrations e Seeds finalizados com sucesso!"
