# Everwell Clinic · Appointment Booking

Open `index.html` for the standalone demo. Use fictional details to request a visit and save the reference. Open **Staff portal** in the same browser to confirm, reschedule, decline, or cancel it. **Check request status** shows the latest decision. This mode stores requests in the browser and has an open demo staff desk.

For a shared queue across browser sessions, run from this folder in PowerShell:

```powershell
$env:EVERWELL_STAFF_KEY = Read-Host "Choose a staff key"
python server.py
```

Open http://localhost:8000. The server uses SQLite and requires the key for staff access. It keeps its own records, separate from the browser-only demo. Set `EVERWELL_DB` to choose a database location. Moving the browser demo to a new URL may make requests saved at the old URL unavailable. Never publish the database or use real patient information in the demo.

Run `python -B test_workflow.py` to check the appointment workflow. To publish the browser-only demo, upload only `index.html`, `clinic.js`, `clinic.css`, and `consultation.jpg`. Photo: [Unsplash](https://images.unsplash.com/photo-1576091160399-112ba8d25d1d).
