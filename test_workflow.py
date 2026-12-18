from datetime import date, timedelta
import sqlite3
import unittest

from server import SCHEMA, dispatch


class Workflow(unittest.TestCase):
    def test_request_review_and_lookup(self):
        with sqlite3.connect(":memory:") as db:
            db.row_factory = sqlite3.Row
            db.executescript(SCHEMA)
            monday = date.today() + timedelta(days=7-date.today().weekday())
            details = dict(name="Example Patient", type="Follow-up", date=monday.isoformat(), time="09:00")
            first, second = [dispatch(db, "create", details, False) for _ in range(2)]
            self.assertEqual(first["status"], "Pending")
            with self.assertRaises(PermissionError):
                dispatch(db, "list", {}, False)
            self.assertEqual(len(dispatch(db, "list", {}, True)), 2)
            dispatch(db, "update", dict(first, status="Confirmed"), True)
            with self.assertRaises(sqlite3.IntegrityError):
                dispatch(db, "update", dict(second, status="Confirmed"), True)
            result = dispatch(db, "lookup", first, False)
            self.assertEqual(result["status"], "Confirmed")
            self.assertNotIn("name", result)


if __name__ == "__main__":
    unittest.main()
