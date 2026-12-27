# Golden Records and Identity Graph

## Present the feature

Open **Overview → Watch identity formation** for an animated walkthrough of a recorded source group. The network starts with source records and adds only available evidence. Pause, step back, or switch between Identity, Evidence and Conflicts. Choose a record or attribute for its observed values and adjacent relationships. Drag nodes or empty space, use Fit to restore the layout, and save the current viewport as SVG or PNG. A candidate ID is a retrieval result only. Candidate links are off by default and excluded from voting.

Choose **Golden Records** to filter profiles by source count, country, field review, recovery or status. Search supports observed names, normalized name keys and member IDs. Open a profile and focus a field to highlight its supporting records. The comparison switch shows normalized text. Provenance lists each candidate, ordered component scores and supporting IDs. The profile title falls back to the anchor name if the canonical name is withheld. The recorded match does not guarantee that all members are actually the same business.

Select **Export page** for the current filtered page or **Export profile** for one identity. JSON preserves field evidence and raw members. CSV and Excel contain selected values and evidence IDs. Spreadsheet fields that resemble formulas are prefixed with an apostrophe. Keep raw and derived data local and follow the challenge dataset redistribution terms.

## Run locally

The included portable data works with the original static HTTP server. No compilation or package download is required to view it. Run commands from the project root.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [Golden Records](http://127.0.0.1:8000/#golden) or [Identity Graph](http://127.0.0.1:8000/#graph). The sample is curated for inspection, not statistically representative. It includes all nine original explorer anchors. The full builder adds groups with recoveries, disagreements, Indic scripts and French records. Candidate-only IDs in the portable view are supplied for the original nine cases.

### Full test index

Use Python 3.12 in a virtual environment. Create one with `python -m venv .venv` and activate it with `.\.venv\Scripts\Activate.ps1` on Windows or `source .venv/bin/activate` on Unix. Stop the static server before using the same port for FastAPI.

```sh
python -m pip install -r requirements-identity.txt
python -m identity_engine.groups
python -m identity_engine.catalog
python -m identity_engine.evaluation
python -m uvicorn identity_engine.api:app --host 127.0.0.1 --port 8000
```

If the full files already exist in generated_data, only the last command is needed. Select **Full index** in Golden Records. The graph follows the selected profile and scope. The static view does not require FastAPI and always starts with the portable sample. Local fonts and native SVG allow disconnected use. Excel and full search require the running API. Stop the API before rebuilding DuckDB. Keep several GB free for the intermediate tables, compressed Parquet, CSV partitions and database. The generated_data directory and local dependencies are ignored by Git.

The S7 builder requires the three test source files and matching_results.tsv.gz. S8 also uses candidate_pairs.tsv.gz. The evaluation uses the three training sources and train_ground_truth.tsv.gz. The source filenames and counts must agree with evidence-data.json. Without the TSV files, `python -m identity_engine.portable` can create a minimal sample from demo-cases.json if no sample is present. That fallback leaves unobserved target countries blank.

## Decision rules

1. **S7 grouping.** One S1 row anchors each group, including singletons. The index joins distinct selected S2/S3 IDs only. It validates source IDs and expected counts and flags targets claimed by multiple anchors. Shared records remain inspectable but cannot vote. No transitive closure or extra match prediction is performed.
2. **S8 consolidation.** Reuse the S0 Indic romanization and Latin folding in ML_MODEL_FILES/translit.py. Compare case-folded tokens. Remove common legal suffixes only in comparison keys and expand a conservative list of street abbreviations. Building extraction takes a tentative leading number, with selected prefixes, from an address. It can miss international, trailing, range or unit formats. No coordinates, registry lookup or external validation are used.
3. Group names at RapidFuzz ratio ≥93, addresses at token-sort ratio ≥90 and building/country by exact normalized agreement. Groups are greedy in stable anchor/ID order. The displayed representative is an observed value. Original names remain available even when folds coincide.
4. Rank a candidate by 40% distinct reporting-source agreement, 25% format quality, 20% within-group source coverage and 15% anchor compatibility. The format term saturates at 12 normalized characters for text. Coverage averages the proportion of populated member values per supporting source. Compatibility uses country and available building numbers. Duplicate rows from one source cannot supply a second independent vote. These are **uncalibrated heuristics**. No source accuracy labels exist. Coverage is a proxy, not a learned trust score.
5. Withhold competing country or building values. A disputed text candidate requires two supporting sources and a score margin of at least 0.10. Recovering missing fields requires two sources. Withhold incompatible addresses and building numbers, and withhold all selected attributes under country disagreement. Retain unresolved alternatives and flag legal suffix conflicts. A supported field can still require review when alternatives exist. Review takes precedence over Recovered, then Singleton and Resolved.
6. **S9 graph.** Typed links are derived from the profile and recorded predictions. Identity mode displays the anchor group, Evidence adds aliases and attributes, and Conflicts isolates contested or withheld fields. Replay shows the derivation in explanatory order. This is not a model inference trace. The graph uses interactive native SVG for local rendering and export. Full evidence is recomputed on demand from source-ordered members to avoid storing a second dense copy of all profiles.

Completeness is the share populated across name, address, building and country. This measure counts an extracted building separately from the address. Withholding a questionable value can reduce completeness. Review flags measure rule disagreement, not ground-truth errors.

## API and tests

### Recorded evaluation

The full build joined 1,732,544 anchors with 5,633,855 distinct selected targets. No selected target was shared. Of the resulting profiles, 108,287 were singletons, 54,499 were resolved without recovery, 847 were recovered without a review flag and 1,568,911 required review. The review rate of 90.6% limits unattended use.

Across 6,930,176 possible field slots, 5,967,370 were populated on the anchors and 5,142,225 were selected after consolidation. The engine recovered 33,120 previously empty slots, including recoveries on profiles that still needed review for other attributes. It withheld 858,265 originally populated slots. Completeness fell from 86.1% to 74.2%. Original values are retained in the comparison view. These results describe a conservative review tool, with no demonstrated overall completeness gain.

The separate training study measured 394 normalized agreements from 715 filled trials for evidence weighting, versus 678 agreements from 1,995 filled trials for majority voting. Among returned fields evidence weighting had higher agreement, but fewer correct reconstructions overall. See identity-evaluation.json for all strategies and slices.

### Local endpoints

See [API schema](http://127.0.0.1:8000/docs) on FastAPI. GET /api/identities accepts q, country, sources, status, conflict, recovery, sort, page and limit. Use /api/statistics for totals. Use /api/golden-records/{id} with optional /provenance or /conflicts, /api/graph/{id} with optional /formation, and /api/export/{id}?fmt=json. POST /api/export?fmt=csv accepts the same filters as JSON and returns a page of up to 500 records. Supported export formats are csv, json and xlsx.

```sh
python -m unittest test_identity
python -m pip install playwright
python browser_check.py
```

Browser testing uses installed Chrome. API tests require the local index. The masking study in Evaluation hides the anchor name and address in separate trials across the first 1,000 nonempty labelled training groups in deterministic hash order. It measures agreement with the original normalized text among returned fields, coverage and median selection time. Country and script slices use the anchor record. It does not measure independently verified field accuracy or the correctness of the submitted predictions. No training labels are added to test identities.
