import os
from getpass import getpass

import uvicorn


if __name__ == "__main__":
    if "HOMEMEALS_DB_PASSWORD" not in os.environ:
        os.environ["HOMEMEALS_DB_PASSWORD"] = getpass("Password PostgreSQL: ")
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000)
