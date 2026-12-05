import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
application = get_wsgi_application()

if bootstrap_password := os.getenv("NAUC_BOOTSTRAP_PASSWORD"):
    from config.bootstrap import initialize

    initialize(bootstrap_password)
