# Entity Resolution Studio: Project Documentation

## 1. Summary

Entity Resolution Studio identifies records that refer to the same real-world business across three data sources. For each Source 1 business, it returns all matching records from Sources 2 and 3, or none.

The system is an eight-stage pipeline. Sparse text retrieval narrows millions of records to at most 50 candidates per business. Three models (**XGBoost**, a **BGE cross-encoder** and **LightGBM**) then decide which candidates are true matches.

| Result | Value |
|---|---|
| Public leaderboard, macro F0.5 | **0.968** |
| Holdout, macro F0.5 (100K businesses) | **0.980 ± 0.0003** |
| Test businesses processed | 1,732,544 |
| Links predicted | 5,633,855 |

**How to read the figures.** Row and link counts come from the data files in this folder. Scores and model settings are *reported* by the submission methodology as shown in the dashboard. They cannot be recomputed here, because the training code, model weights, logs and test labels are not included.

## 2. The problem

The same business can look very different from one source to another:

| Difficulty | Example from the data |
|---|---|
| Different scripts | `Perfect Media Limited` and `परफेक्ट मीडिया लिमिटेड` |
| Typos | `Dawson Lincoln LLC` and `LLC Dawson Lhncoln` |
| Web address as name | `Melinde Anspach, MD` and `melindeanspachmd.com` |
| Reordered address | `510 Ellis Creek, Sugar Land` and `SUGAR LAND, 510 ELLIS CREEK` |
| Missing address | `Hassan Family`, with no address |
| Look-alikes that are *not* selected | `4201 64-74A` and `4205 64-74a`, near-identical names |

Three things make it harder still:

- **Scale.** Comparing every test business with every test record would mean about 17 trillion comparisons.
- **Variable answers.** A business can have anything from no matches to eleven.
- **An unseen country.** France appears in the test data but not in training.

## 3. Data

Each source record has four fields: `entity_id`, `business_name`, `business_address` and `country`.

| | Source 1 | Source 2 | Source 3 | Total |
|---|---:|---:|---:|---:|
| Training | 2,206,821 | 5,034,616 | 5,285,603 | 12,527,040 |
| Test | 1,732,544 | 4,887,273 | 5,082,316 | 11,702,133 |

| Source 1 by country | US | India | France |
|---|---:|---:|---:|
| Training | 1,323,633 | 883,188 | 0 |
| Test | 663,106 | 809,986 | 259,452 |

Names are always present. About 3% of Source 2 and 3 addresses are empty; Source 1 addresses never are.

The training labels contain **7,638,365 links**, an average of 3.46 per business. 123,247 businesses (5.6%) have no match. No Source 2 or 3 record is linked to more than one business, which supports the one-to-one rule in the final stage.

## 4. Architecture

```mermaid
flowchart TD
    A["Raw records<br/>Sources 1, 2, 3"] --> S0["S0 Normalize"]
    S0 --> S1["S1 Split and label<br/>(training only)"]
    S0 --> S2["S2 Retrieve candidates<br/>max 50 per business"]
    S2 --> S3["S3 Build 53 pair features"]
    S3 --> S4["S4 XGBoost<br/>score every pair"]
    S1 -. "labels" .-> S4
    S4 -->|"score 0.002 to 0.998"| S4X["S4x BGE cross-encoder<br/>and logistic combiner"]
    S4 -->|"clear-cut"| S6
    S4X --> S6["S6 LightGBM<br/>threshold 0.71, one-to-one pass"]
    S6 --> O["matching_results.tsv"]
```

*S5 is the step that runs S4 and S4x on the test set, so it has no separate box.*

The design is a **cascade**: cheap methods handle the bulk of the data, and expensive ones see only what remains.

| Step | What remains (test set) |
|---|---:|
| All possible pairs | about 17 trillion |
| After retrieval (S2) | 85,986,019 candidate pairs |
| After the final decision (S6) | 5,633,855 links (6.6% of candidates) |

### Stages

**S0, Normalize.** Reduces superficial differences: converts Indic scripts to Latin, removes accents and legal suffixes (Inc, Ltd, SARL), standardizes street and state names, and extracts address numbers.

**S1, Split and label.** Divides the labelled data into training, early-stopping, validation and holdout sets, keeping related records together and balancing countries. The holdout is scored only after all choices are fixed.

**S2, Retrieve candidates.** Two searches run within each country, and their results are merged and capped at 50. Both give rare terms more weight (IDF), so an unusual name counts for more than "Services".

| Search | Compares | Good at |
|---|---|---|
| `W_all`, top 40 | Whole words from name and address | Reordered words, shared addresses |
| `C_all`, top 40 | 3-letter pieces of consonants, anchored by address words | Typos and transliteration differences |

Reported recall is 97.2%. A match missed here cannot be recovered later.

**S3, Build pair signals.** Computes 53 features per pair: name and address similarity, number agreement, script, retrieval rank and competition. *Reverse-competition* features capture whether another business has a stronger claim to the same record.

**S4, Stage-1 score.** XGBoost scores every candidate pair.

**S4x, Rerank uncertain pairs.** The cross-encoder rescores pairs XGBoost placed between 0.002 and 0.998. A logistic combiner merges the two scores.

**S5, Run test inference.** Applies the trained S4 and S4x models to the test candidates.

**S6, Finalize.** LightGBM rescores pairs using group context. Pairs above 0.71 are kept, and a one-to-one pass ensures that each record belongs to only one business.

## 5. Models

| Model | Type | Role | Hardware | Reported settings |
|---|---|---|---|---|
| **XGBoost** | Gradient-boosted trees | Score every pair | GPU | 53 features, depth 8, learning rate 0.05, early stopping |
| **BGE reranker** | Multilingual transformer cross-encoder | Re-examine uncertain pairs | GPU | Fine-tuned; score band 0.002–0.998 |
| **Logistic combiner** | Logistic regression | Merge XGBoost and BGE scores | Not stated | Not stated |
| **LightGBM** | Gradient-boosted trees | Final, context-aware decision | CPU | Threshold 0.71 |

### Why these models

**XGBoost** suits numeric features such as similarity scores and ranks. It is fast enough to score tens of millions of pairs, and can learn combinations such as "similar name, but different building number".

**The BGE cross-encoder** reads both records *together*, so it can judge meaning that hand-built features miss. Being multilingual, it can also handle different languages and scripts. It is slow: scoring only the uncertain pairs still took about 2.6 hours.

**LightGBM** answers a different question. Earlier models judge each pair alone; this one compares a candidate with its rivals and siblings. For example, a record with no address is more believable if it closely resembles others that already match well.

## 6. Evaluation

### The metric: macro F0.5

$$F_{0.5} = \frac{1.25 \times P \times R}{0.25 \times P + R}$$

*P* (precision) is the share of predicted links that are correct. *R* (recall) is the share of true links found. F0.5 favours precision, because wrongly merging two businesses is worse than missing a link:

| Case | Precision | Recall | F0.5 |
|---|---:|---:|---:|
| Cautious: misses half the links | 1.0 | 0.5 | **0.83** |
| Careless: half the links are wrong | 0.5 | 1.0 | **0.56** |

"Macro" means that the score is calculated per business and then averaged. A business with no true match scores 1.0 if left empty and 0.0 if given any link.

### Reported results

| Measurement | Score |
|---|---:|
| Public leaderboard | 0.968 |
| Holdout, overall | 0.980 ± 0.0003 |
| Holdout, US | 0.985 |
| Holdout, India | 0.972 |
| France | about 0.911 (*estimated, not measured*) |

The French figure is inferred from the leaderboard score and each country's share of the test set. France's absence from the training data is the likely reason the leaderboard score is below the holdout score.

### Output checks

These were run directly on the full output files:

| Check | Result |
|---|---|
| Every test business has exactly one output row | Pass (1,732,544) |
| Every selected record was in that business's candidates | Pass |
| No record is assigned to two businesses | Pass |
| No business has more than 50 candidates | Pass |

These confirm that the output is consistent, not that each prediction is correct.

| Predicted links | Businesses | Share |
|---|---:|---:|
| None | 108,287 | 6.3% |
| One | 130,869 | 7.6% |
| Two or three | 753,347 | 43.5% |
| Four or more | 740,041 | 42.7% |

The share with no link (6.3%) is close to that in the training labels (5.6%).

## 7. Dashboard

A static web page (HTML, CSS and plain JavaScript) with no installation, build step or backend. It displays recorded results and does not run the models.

| Tab | Content |
|---|---|
| 01 Resolution explorer | Nine test businesses with candidates and final decisions |
| 02 Pipeline & evaluation | Scores, the eight stages and known challenges |
| 03 Data & run evidence | Raw samples, training examples and output statistics |

To run it, open PowerShell in this folder and enter:

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8000>. See [DEMO_GUIDE.md](DEMO_GUIDE.md) for a presentation script.

## 8. Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | The dashboard |
| `demo-cases.json` | The nine explorer examples |
| `evidence-data.json` | Samples and statistics for tab 03 |
| `train_source1/2/3.tsv.gz` | Training records |
| `train_ground_truth.tsv.gz` | Training labels |
| `test_source1/2/3.tsv.gz` | Test records |
| `candidate_pairs.tsv.gz` | Output of retrieval (S2) |
| `matching_results.tsv.gz` | Final predictions (S6) |

The dashboard needs only the first five files. The `.tsv.gz` files (about 1.5 GB) are for reference.

## 9. Compute requirements

The methodology reports a full run of about **five hours** on 32 vCPUs and an NVIDIA L4 GPU, including about 34 minutes to train the cross-encoder and 2.6 hours to score uncertain pairs. The dashboard runs on any laptop.

## 10. Limitations and future work

| Limitation | Possible improvement |
|---|---|
| Retrieval misses about 2.8% of true matches | Add embedding-based search for names that share little text |
| No French training data | Label a small French sample |
| Records without addresses are ambiguous | Add fields such as phone or website |
| No confidence or reason saved per match | Save pair scores and key features |
| The dashboard cannot process new records | Add a backend that serves the trained models |
| Results cannot be reproduced from this folder | Include source code, weights and logs |

## 11. Glossary

| Term | Meaning |
|---|---|
| **Entity resolution** | Finding records that refer to the same real-world thing |
| **Blocking / retrieval** | Quickly narrowing the search to likely candidates |
| **Cross-encoder** | A model that reads two texts together and scores how well they match |
| **Reranker** | A slower, more accurate model that rescores an earlier model's results |
| **Gradient-boosted trees** | Many small decision trees, each correcting the previous ones |
| **IDF** | Inverse document frequency: a weighting that gives rare words more importance |
| **Holdout** | Labelled data kept aside for a final, unbiased test |
| **Singleton** | A business with no match in the other sources |
