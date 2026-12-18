"""Run from any directory with EVERWELL_STAFF_KEY set. Python standard library only."""
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hmac
import json
import os
import sqlite3
import uuid

ROOT = Path(__file__).resolve().parent
KEY = os.environ.get("EVERWELL_STAFF_KEY", "")
DB = os.environ.get("EVERWELL_DB", str(ROOT / "requests.sqlite3"))
ASSETS = {"index.html": "text/html; charset=utf-8", "clinic.css": "text/css", "clinic.js": "application/javascript", "consultation.jpg": "image/jpeg"}


def dispatch(db, action, data, authorized):
    if action in ("list", "update") and not authorized:
        raise PermissionError("Invalid staff key.")
    if action in ("create", "update"):
        when = date.fromisoformat(data["date"])
        if when <= date.today() or when.weekday() > 4 or data["time"] not in ("09:00","10:00","11:00","13:00","14:00","15:00","16:00"):
            raise ValueError("Choose a future weekday and a clinic time.")
    if action == "create":
        name = data["name"].strip()
        if not 0 < len(name) <= 80 or data["type"] not in ("Primary care","Preventive visit","Follow-up"):
            raise ValueError("Enter a name and valid visit type.")
        ref = str(uuid.uuid4())
        db.execute("INSERT INTO visits VALUES (?,?,?,?,?,?)", (ref,name,data["type"],data["date"],data["time"],"Pending"))
    elif action == "list":
        return [dict(row) for row in db.execute("SELECT * FROM visits ORDER BY rowid DESC")]
    elif action in ("update", "lookup"):
        ref = data["id"]
        if action == "update":
            if data["status"] not in ("Pending","Confirmed","Declined","Cancelled"):
                raise ValueError("Invalid status.")
            db.execute("UPDATE visits SET date=?,time=?,status=? WHERE id=?", (data["date"],data["time"],data["status"],ref))
    else:
        raise LookupError("Unknown action.")
    row = db.execute("SELECT id,type,date,time,status FROM visits WHERE id=?", (ref,)).fetchone()
    if not row:
        raise LookupError("Request not found.")
    return dict(row)


SCHEMA = """CREATE TABLE IF NOT EXISTS visits (id TEXT PRIMARY KEY,name TEXT,type TEXT,date TEXT,time TEXT,status TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS confirmed_slot ON visits(date,time) WHERE status='Confirmed';"""


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, mime, body):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        file = self.path.split("?")[0].removeprefix("/") or "index.html"
        if file not in ASSETS:
            return self.send_error(404)
        body = (ROOT/file).read_bytes()
        if file == "index.html":
            body = body.replace(b'<html lang="en">', b'<html lang="en" data-shared>')
        self.reply(200, ASSETS[file], body)

    def do_POST(self):
        if not self.path.startswith("/api/"):
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size < 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError("Expected a small JSON request.")
            data = json.loads(self.rfile.read(size))
            authorized = hmac.compare_digest(self.headers.get("Authorization","").encode(), f"Bearer {KEY}".encode())
            with sqlite3.connect(DB) as db:
                db.row_factory = sqlite3.Row
                result = dispatch(db,self.path[5:],data,authorized)
            status = 200
        except PermissionError as e:
            status, result = 403, {"error": str(e)}
        except LookupError:
            status, result = 404, {"error":"Request not found."}
        except sqlite3.IntegrityError:
            status, result = 409, {"error":"That appointment time is already confirmed."}
        except (ValueError, TypeError, AttributeError, sqlite3.ProgrammingError):
            status, result = 400, {"error":"Check the request details and choose a future weekday."}
        self.reply(status, "application/json", json.dumps(result).encode())


if __name__ == "__main__":
    if not KEY:
        raise SystemExit("Set EVERWELL_STAFF_KEY before starting the clinic.")
    with sqlite3.connect(DB) as db:
        db.executescript(SCHEMA)
    print("Everwell Clinic: http://localhost:8000", flush=True)
    ThreadingHTTPServer(("127.0.0.1",8000), Handler).serve_forever()
