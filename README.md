# Entity Resolution Studio Dashboard

## Golden Records and Identity Graph

From Overview select **Watch identity formation**. Inspect **Golden Records** for source comparisons and review flags, and **Identity Graph** for recorded links. Keep identity-sample.json, identity-evaluation.json, identity.js, network.js and identity.css with the dashboard. See the [identity guide](IDENTITY_ENGINE.md) for full search, rebuilding and export instructions.

This is a portable, static copy of the project dashboard. It needs no package installation, build step, backend, or external service. The browser loads the included JSON files locally over HTTP. The archive also carries the original compressed TSV data and output artifacts for optional reference or further analysis.

## Requirements

- A current version of a browser such as Firefox, Chrome, Edge, or Safari.
- Python 3 for the built-in HTTP server, or Visual Studio Code with the Live Server extension.

Node.js and npm are not required.

## Run on macOS or Linux

1. Extract `dashboard.zip` to a folder.
2. Open a terminal in the extracted folder (the folder containing `index.html`).
3. Start a local server:

   ```sh
   python3 -m http.server 8000 --bind 127.0.0.1
   ```

4. Open <http://127.0.0.1:8000> in your browser.
5. To stop the server, return to the terminal and press `Ctrl+C`.

## Run on Windows

1. Extract `dashboard.zip` using File Explorer, or in PowerShell:

   ```powershell
   Expand-Archive -Path .\dashboard.zip -DestinationPath .\dashboard
   ```

2. Open PowerShell in the extracted `dashboard` folder.
3. Start the server:

   ```powershell
   py -m http.server 8000 --bind 127.0.0.1
   ```

   If `py` is not available, use `python -m http.server 8000 --bind 127.0.0.1`.

4. Open <http://127.0.0.1:8000> in your browser. Stop the server with `Ctrl+C`.

## Files

Keep these files together in the same folder:

- `index.html` — dashboard layout and interface.
- `styles.css` — presentation and responsive styling.
- `app.js`, `dashboard.js`, `shell.js` and `ui.css` — shared navigation, overview, research views and record tools.
- `assets/` — locally hosted Inter, Plus Jakarta Sans and JetBrains Mono.
- `demo-cases.json` — sampled test records, their candidate pools, and recorded output IDs.
- `evidence-data.json` — sampled training labels, raw sample records, file statistics, and output summaries.
- `README.md` — these instructions.

The following compressed TSVs are optional reference files and are not included in this GitHub repository because of their size and redistribution terms. The dashboard does not load or depend on them:

- Training: `train_source1.tsv.gz`, `train_source2.tsv.gz`, `train_source3.tsv.gz`, `train_ground_truth.tsv.gz`.
- Test: `test_source1.tsv.gz`, `test_source2.tsv.gz`, `test_source3.tsv.gz`.
- Recorded test outputs: `candidate_pairs.tsv.gz`, `matching_results.tsv.gz`.

The archive is approximately 1.5 GB with these original compressed files included. Leave them compressed unless a separate data-processing task requires extraction. Their presence does not change the dashboard's loading or behavior; it continues to render the compact JSON snapshots.

The page fetches the JSON files by relative path. Opening `index.html` directly with a `file://` URL is not supported because browsers commonly block those fetches; use the local HTTP server above. If you change the port, use the URL printed by the server.

## What the dashboard contains

Use the sidebar to switch between Overview, Record explorer, Golden Records, Identity Graph, ML pipeline, Evaluation and Dataset explorer. Select a business on the overview to inspect its recorded candidate pool. Search, filters, sample rows, candidate-pool records, and aggregate summaries are rendered from the included JSON snapshots.

The static explorer displays saved artifacts. The compressed challenge data is supplied for optional use and is not covered by the source-code license; check the challenge organizer's terms before redistributing it. This workspace includes pipeline scripts in `ML_MODEL_FILES`. It does not include model weights, historical run logs, or test ground-truth labels. Test output selections are predictions, not verified labels. The dashboard can be used offline after extraction and does not require external fonts, APIs, or network access.
