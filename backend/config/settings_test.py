import os

os.environ.setdefault("DJANGO_SECRET_KEY", "test-only-secret")

from config.settings import *  # noqa: F403
