# Dashboard Demo Guide

A script for presenting Entity Resolution Studio to an evaluator in about 8 minutes. Lines marked **Say** can be spoken as written.

For technical background, see [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md).

## 1. Before the evaluator arrives

1. Open PowerShell in the project folder (the one containing `index.html`).
2. Start the server:

   ```powershell
   py -m http.server 8000 --bind 127.0.0.1
   ```

3. Open <http://127.0.0.1:8000> in Chrome or Edge. Do not double-click `index.html`; the data will not load that way.
4. Open **Record explorer** and check that the left panel lists businesses and that **All examples** shows **9**.
5. Visit each of the seven sidebar views, then return to **Overview**. No internet is needed after this.

Leave the PowerShell window open during the demo. Press `Ctrl+C` in it when you finish.

> **Know this first:** the dashboard shows the *recorded output* of a completed run. It does not run the models live. Point to the **Recorded artifacts** badge in the header.

## Identity walkthrough

Select **Watch identity formation** on Overview. Pause to inspect the recorded connections. Open the Golden Record and compare raw and normalized text. Select **Provenance** to show why fields were selected or withheld.

## 2. Demo at a glance

| Time | Where | Point to make |
|---|---|---|
| 0:00–1:00 | Top of page | The problem, and what this dashboard is |
| 1:00–4:30 | Record explorer | Four real examples: match, reject, many matches, unseen country |
| 4:30–6:30 | Evaluation and ML pipeline | The models and the scores |
| 6:30–7:30 | Dataset explorer | Scale, and what is and is not verified |
| 7:30–8:00 | Any | Close |

**Only 3 minutes?** Do the opening, the Mountain Legacy example, the three score cards in **Evaluation**, and the close.

## 3. The script

### Opening (1 minute)

**Show:** the Overview network and the **Recorded artifacts** badge.

**Say:**
> "The same business often appears in different databases with different spellings, address formats, even different scripts. We have three sources. For each business in Source 1, our system finds its matching records in Sources 2 and 3. Across the test set, that is 1.7 million businesses searched against almost 10 million records.
>
> The full run needs a GPU and about five hours, so this dashboard plays back its recorded results."

### Record explorer (3.5 minutes)

Each example reads left to right: **source record → candidates → final decision**. To open one, type its name in the search box (press `/` to jump there). Clear the box before the next search.

#### Example 1: The right answer is not the closest name

**Do:** search `Mountain Legacy`. Point at the first two candidates.

| | Name | Address | Decision |
|---|---|---|---|
| Source | Mountain Legacy Wireless Inc. | 4201 64-74A, Rutherfordton | |
| Candidate 1 | Mountain Legacy | **4201** 64-74A, Rutherfordton | **Selected** |
| Candidate 2 | Mountain Legacy Wireless Inc | **4205** 64-74a, Rutherfordton | Rejected |

**Say:**
> "Candidate 2 has the same name, so simple name matching would pick it. But its building number is 4205, not 4201. The system selected the shorter name at the right address, because it weighs name and address together."

#### Example 2: Knowing when to say no

**Do:** clear the search, then search `Naum`. Click **Selected 0**, then **All 50**.

**Say:**
> "Fifty candidates, and the system chose none. The nearest is Naum Co on the same street, but at 10771 instead of 10763. Our metric punishes false matches more heavily, so when the evidence is weak the system makes no link."

#### Example 3: One business, many records

**Do:** search `Zephos`. Click **Selected 6**.

**Say:**
> "Here it found six records. Two of them have no address at all. The last stage looks at candidates as a group, so strong matches can support weaker ones."

*If pressed: we can see that they were selected, but the files do not record the reason for an individual decision.*

#### Example 4: A country it never trained on

**Do:** search `Ch Danse`. Click **Selected 3**.

**Say:**
> "Training data covered only the US and India. This is France. It matched despite the misplaced accent in 'Dànse' and the abbreviated 'R.' for 'Rue'. It did not select 'Ch Ecole', a different business at the same address."

**Spare example, for multiple scripts:** search `Chaos Group`. One selected record has its state written in Telugu (తెలంగాణ).

### Evaluation and ML pipeline (2 minutes)

**Do:** open **Evaluation** and point at the three score cards.

**Say:**
> "Our public leaderboard score is 0.968, and 0.980 on held-out data that we did not use for any choices. The measure is F-0.5, which favours precision."

**Do:** open **ML pipeline** and scroll to the eight stages. Expand **S2**, **S4**, **S4x** and **S6** as you name them.

**Say:**
> "It works like a funnel, with cheap methods first and expensive ones last:
> - **S2, retrieval,** cuts 10 million records to at most 50 per business.
> - **S4, XGBoost,** scores each pair on 53 features.
> - **S4x, a BGE cross-encoder,** is a language model that reads both records together. It is slow, so it only sees pairs XGBoost is unsure about.
> - **S6, LightGBM,** makes the final decision using the whole group of candidates."

### Dataset explorer (1 minute)

**Do:** point at the four numbers at the top: 12.5 million training records, 11.7 million test records, 7.6 million labelled links, 5.6 million predicted links.

**Do:** in **Raw source records**, set FILE to **Test · Source 3**. Then scroll to **Ground-truth match examples** and click **S1-196896192**.

**Say:**
> "This is the raw data. In this labelled example, 'Perfect Media Limited' in English matches the same name in Hindi script. The system learns from examples like this.
>
> We also state our limits here: there are no test labels in these files, so the scores are reported, not recalculated by the dashboard."

### Close (30 seconds)

**Say:**
> "To summarise: we narrow 10 million records to 50 candidates, score them with three models of increasing depth, and link only when confident. That scored 0.968 on the public leaderboard, including a country with no training data."

## 4. Likely questions

**Can you run it live on a new business?**
Not from this dashboard. The run needs a GPU and the trained models, neither of which is in this package. Every example shown is a real row from the output file.

**Why three models instead of one?**
Cost and accuracy. The cross-encoder is too slow for all 86 million candidate pairs. XGBoost settles the easy ones, the cross-encoder handles the doubtful ones, and LightGBM adds group context.

**Why F0.5 and not accuracy?**
Almost every possible pair is a non-match, so a system that links nothing would still look accurate. F0.5 measures the links themselves, and values precision because merging two different businesses is costly.

**What if retrieval misses the correct record?**
It is lost; later stages cannot recover it. Reported retrieval recall is 97.2%, and this is our main ceiling.

**How did you avoid overfitting?**
Ground truth was split into training, early-stopping, validation and holdout sets. The threshold was chosen on validation. The holdout was scored only after choices were fixed.

**Why is the leaderboard score lower than the holdout?**
The leaderboard includes France, which had no training data. The holdout covers only the US and India.

**Is the France score of 0.911 measured?**
No. It is inferred from the overall score and each country's share of the test set.

**What does the 0.71 threshold mean?**
A pair must score at least about 0.71 to be linked. It was chosen to maximise F0.5 on validation data.

**Can two businesses claim the same record?**
No. A final one-to-one pass prevents it. We checked the output: all 5,633,855 links point to different records.

**Why are selected records at the top of the candidate list?**
The list is in the original file order, and selected records come first in almost every row. That suggests strongest-first ordering. The dashboard does not rearrange it.

**What would you improve?**
Retrieval recall first, then labelled French data.

**If you don't know:**
> "That detail isn't recorded in the files I have here, so I'd rather check than guess."

## 5. If something goes wrong

| Problem | Fix |
|---|---|
| "Example data could not be loaded" | You opened the file directly. Use <http://127.0.0.1:8000>. |
| `py` is not recognised | Use `python -m http.server 8000 --bind 127.0.0.1`. |
| Address already in use | Change `8000` to `8001` in both the command and the URL. |
| "This site can't be reached" | The PowerShell window was closed. Start the server again. |
| "No examples match these filters" | Clear the search box, then click **All examples** and country **All**. |
| A list of files appears | The server was started in the wrong folder. |

## 6. Do not say

- "The model is predicting this now." → Say "the recorded output shows".
- "This match is confirmed correct." → Say "the system selected this"; test answers are not available.
- "The system is 96.8% accurate." → Say "an F0.5 score of 0.968".
- "We measured 0.911 on France." → Say "we estimate".
