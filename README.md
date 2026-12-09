# Ayah

A static, personal Arabic learning tracker. It has no database, account system, or build step.

## Run locally

From this folder, start a local web server:

```powershell
py -m http.server 8000
```

Open <http://localhost:8000>. Enter a display name, then log learning minutes and an optional note. The name and progress save automatically in that browser's local storage and survive refreshes and site code updates. Use the year selector above the heatmap to browse earlier years; yearly totals and active-day counts follow the selected year, while the current streak stays current.

## Data and backups

GitHub Pages serves the app files; it does not store your learning data. Each browser keeps its own data for the deployed site's origin. Data stays available in that browser as long as its local storage is not cleared and the site remains at the same origin. It does not sync between people, devices, or different site origins (for example, localhost and GitHub Pages).

Download the current backup at any time. Ayah also keeps one rolling snapshot of the progress from just before the latest name, session, or restore update; **Download previous backup** saves that snapshot as JSON. The previous snapshot becomes available after the first update. Restore a backup by uploading the `.json` file or by pasting its full JSON text into the restore field. The heatmap, totals, notes, and streak are recalculated from the restored daily logs.
