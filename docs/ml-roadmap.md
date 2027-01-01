# Predict tomorrow’s energy

Use the last ten local calendar days to predict one person’s **mean energy tomorrow**, on a scale of 1–5. Train on the Mac and run inference offline in the existing iPhone PWA. Keep the workflow free and local.

This is an implementation plan. Each milestone ends with a check you can run before moving on. The first learning goal is to **trace a prediction back to its model, code and data, then safely change one of them**.

## What runs when

```mermaid
flowchart TD
    S[Manual start on Mac] --> D[Snapshot CSV with DVC]
    D --> V[Validate and build daily windows]
    V --> T[Train and evaluate in time order]
    T --> M[Track runs in local MLflow]
    M --> C[Register candidate automatically]
    C --> P{Approve this version?}
    P -->|No| K[Keep current release]
    P -->|Yes| E[Export, test and deploy automatically]
    E --> A[Offline iPhone PWA]
    A --> L[Local predictions and later outcomes]
    L --> R[Review drift and accuracy on Mac]
    R -.-> S
    G[Code change] --> I[Automated tests with fixtures]
    I -.->|Required checks| P
```

Two decisions stay manual. Start retraining when you want to test new data or code. Approve an exact candidate after reviewing the evidence in MLflow. Automate the work between these decisions and the release after approval. Ordinary code checks can train on test fixtures without touching the live registry.

## Starting point

- Read only `exports/mood_checkins.csv`. Leave the source and dated phone exports alone. The CSV is ignored by Git and must be available locally for the first snapshot.
- The current 31 consecutive days yield 21 overlapping examples. Only two period phases appear and energy 5 is absent. Use the results to verify the workflow. They cannot establish accuracy on personal data.
- Days 1–10 predict day 11. Days 2–11 predict day 12. Continue through day 31. Never use a field from the target day as an input.
- Assume complete days for this exercise. Defer imputation and irregular histories until working with real data.

## Milestones

### 1. Set up a reproducible workspace

- [ ] Keep the existing PWA and exploration notebook. Put reusable Python code under `ml/`, configuration under `ml/config/`, schemas under `ml/schemas/` and tests under `tests/`.
- [ ] Use the existing `pyproject.toml`, `uv` and `uv.lock`. Add scikit-learn, pytest, DVC and MLflow as needed. Record the Python and JavaScript test runtimes.
- [ ] Keep the DVC remote, MLflow SQLite database, artifacts and release history outside the web root. Serve only an allowlist of PWA assets from a dedicated build directory. The current development command serves the repository root.

**Done when** a clean checkout can restore dependencies and run the existing app tests. The served directory contains no exports, experiment files or Git metadata.

**Study** `dependency locking` · `build isolation` · `reproducibility`

### 2. Define what one day means

- [ ] Write a versioned input contract for `timestamp`, `sleepHours`, `periodPhase`, semicolon-separated `mood` and integer `energy` from 1 to 5. Ignore unrelated columns, including notes. Validate required names, ranges and types before training.
- [ ] Sort by timestamp. Convert timestamps to a consistent local calendar, initially `Europe/Amsterdam`. Record the timezone in the feature configuration and use it in both runtimes.
- [ ] For each day take the first check-in’s sleep, latest recorded phase, union of mood tags and mean energy. This matches the daily energy chart in [app.js](../app.js) and avoids later check-ins overwriting sleep with a slider default.
- [ ] Test two check-ins on one day, repeated tags, midnight, a daylight-saving transition and a missing date. Reject incomplete training histories with an actionable diagnostic. On the phone, skip an unavailable forecast and keep check-ins working.

**Done when** the current file produces 31 ordered daily records and a broken fixture identifies the offending field or date.

**Study** `data contracts` · `schema evolution` · `time zones` · `pytest fixtures`

### 3. Version data independently of code

- [ ] Copy only the chosen CSV into a dedicated DVC workspace such as `data/checkins.csv`. Track its [DVC pointer](https://doc.dvc.org/command-reference/add) in Git. Keep `exports/` ignored.
- [ ] Push snapshots to a local filesystem remote. Record the pointer’s content hash, schema version, row count and date range. Keep an independent backup if losing the Mac would lose the data.
- [ ] In a scratch workspace, switch between two fixture snapshots and restore the first. Verify its hash and daily records.

**Done when** the original snapshot is reproducible without relying on what happens to be in `exports/` today.

**Study** `dvc add` · `dvc push` · `dvc pull` · `data lineage`

### 4. Build and freeze the feature definitions

- [ ] Write one versioned configuration with window length 10, ordered feature names, tag vocabulary, phase categories, aggregation rules and target definition. Never derive vector order from the UI or from categories observed in a fold.
- [ ] Start with the small proposed tag list below. The CSV has 11 distinct tags after removing `relaxed`. Review the selection before the first run, then keep it fixed across folds. Count unselected or unfamiliar tags in diagnostics without changing the model’s inputs.

| Input | Ridge A | Ridge B |
|---|---|---|
| Daily sleep hours | Mean, population standard deviation, latest | Same |
| Period phase | Latest phase, one indicator per app phase | Same |
| Mood | Days selected per tag, 0–10 | Same |
| Daily mean energy | Omitted | Mean, population standard deviation, latest |

Proposed starting tags are `okay`, `grateful`, `happy`, `meh`, `excited`, `worried` and `lonely`. Use stable values from [index.html](../index.html). Freeze the four phase values `early`, `end`, `recently-finished` and `1-2-weeks-before`, including phases absent from this snapshot.

- [ ] Create a small shared test fixture with hand-calculated features. Changing day 11’s energy must change the first label and leave the first input vector unchanged.

**Done when** the current data produces 21 examples per model and both variants have identical target dates. Adding an unrelated mood chip cannot reorder the inputs.

**Study** `sliding windows` · `one-hot encoding` · `feature contracts` · `target leakage`

### 5. Train the baseline and both Ridge models

- [ ] Predict tomorrow’s energy using today’s mean energy as the persistence baseline.
- [ ] Compare Ridge A and B using the same fixed starting regularization strength, for example `alpha=1.0`. Use a scikit-learn pipeline with `StandardScaler` followed by `Ridge`. Fit the entire pipeline separately inside each training fold.
- [ ] Keep raw predictions for diagnostics. Clip predictions to [1, 5] before computing application metrics. Round only for display. Record how often clipping occurs.

**Done when** all three methods predict the same dates and none require tomorrow’s check-in.

**Study** `baseline` · `L2 regularization` · `StandardScaler` · `Pipeline`

### 6. Evaluate in chronological order

- [ ] Use [TimeSeriesSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html) with three folds, three validation examples per fold and zero gap. Each row represents a one-day-ahead forecast. Keep the fitted model fixed within a fold and update the ten-day history as each day finishes.

| Fold | Training target days | Validation target days |
|---|---|---|
| 1 | 11–22 | 23–25 |
| 2 | 11–25 | 26–28 |
| 3 | 11–28 | 29–31 |

- [ ] Save each forecast, actual value and baseline error. Report per-fold and pooled mean absolute error (MAE) in energy points, with root mean squared error (RMSE) as a secondary metric.
- [ ] Treat these nine validation predictions as a demonstration. Overlapping histories make errors dependent. When more data arrives, reserve a later untouched test period before tuning.

**Done when** every training target predates its validation targets and the nine saved predictions per method reproduce the reported metrics.

**Study** `walk-forward validation` · `out-of-fold predictions` · `MAE` · `RMSE`

### 7. Make every MLflow run explainable

- [ ] Configure [local MLflow Tracking](https://mlflow.org/docs/latest/ml/tracking/) with a SQLite backend and a local artifact directory. Point both training and the UI to the same store. Bind the UI to localhost.
- [ ] Create an `energy-prediction` experiment. Use one parent run per comparison and a child run for each method. Log manually first using the [tracking APIs](https://mlflow.org/docs/latest/ml/tracking/tracking-api/).

| Log in MLflow | Record | Question it answers |
|---|---|---|
| Tags and dataset inputs | Git revision, source changes if any, DVC hash, schema and feature versions, synthetic flag | Can I recreate this run? |
| Parameters | Window, timezone, tag list identifier, alpha, fold settings | What changed? |
| Metrics | MAE and RMSE by fold and overall, baseline difference, clipping rate | Did the change help? |
| Artifacts | Resolved configuration, ordered features, fold boundaries, error plots and evaluation table | Where did it fail? |
| Fitted model | Full preprocessing pipeline, signature, synthetic example and environment | Can another process load it? |

- [ ] Repeat one run with only alpha changed. Compare the two runs in the UI. Restore the first code revision, dependencies and data snapshot in a clean workspace and reproduce its predictions.

**Done when** starting from a run ID is enough to reconstruct what was trained and explain any score difference. Keep raw personal records out of logs.

**Study** `start_run` · `log_input` · `log_metric` · `log_artifact` · `nested runs` · `lineage`

### 8. Register candidates and review promotion

- [ ] After evaluation, refit the selected Ridge configuration on all available training examples. Keep evaluation scores linked to the out-of-fold predictions. Record the refit separately with its source run ID.
- [ ] Log a [model signature and input example](https://mlflow.org/docs/latest/ml/model/signatures/). Check feature order, units and window semantics separately. Test a reload before registering.
- [ ] Automatically register a successful refit under `energy-predictor` and point `@candidate` at its version. Preserve `@champion` until the approved release succeeds. Use [registry aliases](https://mlflow.org/docs/latest/ml/model-registry/workflow/) for discovery and a numeric version for approval, export and rollback.
- [ ] Review baseline and prior model performance on comparable dates, compatibility tests and failure cases. Keep this synthetic release clearly marked as a demo. If the candidate loses to persistence, retain the baseline or previous release for regular use.

**Done when** rejecting a candidate leaves the current release intact and moving the candidate alias cannot change an already approved build.

**Study** `model signatures` · `registered versions` · `aliases` · `promotion gates`

### 9. Automate the training pipeline

- [ ] Define validation, feature creation, training and evaluation in `dvc.yaml`. Declare code, snapshot, configuration and environment dependencies. Commit `dvc.lock`. Check [what dvc repro reruns](https://doc.dvc.org/command-reference/repro) after a change.
- [ ] Provide one manual training entry point on the Mac. Automate snapshot selection, checks, pipeline execution, MLflow logging and eligible candidate registration after that trigger.
- [ ] Keep registry writes outside cached transformations. Use a saved run and artifact identifier to avoid duplicate registrations on retries. Verify that cached outputs still link to existing artifacts.

**Done when** a new snapshot reruns dependent steps, changing only alpha reuses features, and retrying an unchanged successful job creates no duplicate version.

**Study** `DAG` · `cache invalidation` · `idempotency` · `continuous training`

### 10. Run the exact approved model offline

- [ ] Export a versioned JSON bundle with model type and version, feature contract, ordered names, scaling means and scales, Ridge coefficients, intercept, clipping bounds and release identifier.
- [ ] In `inference.js`, build the same daily features as Python and apply the exported transformation. Use the shared fixtures to compare feature vectors, raw predictions and clipped results within an agreed tolerance, initially `1e-6`.
- [ ] Display the forecast for tomorrow after ten consecutive days including today. Refresh after another check-in today. Keep the last prediction made before the target day for evaluation. Never fill in past forecasts using later data.
- [ ] Update [sw.js](../sw.js) to cache the app and matching model together. Test offline launch, a stale cache, invalid JSON and an unsupported schema. Hide unavailable forecasts gracefully.

**Done when** the iPhone can predict offline, Python and JavaScript agree, and a broken model cannot prevent a check-in.

**Study** `serialization` · `training-serving skew` · `numerical parity` · `service workers`

### 11. Automate tests, deployment and rollback

- [ ] Run automated CI on code changes using small synthetic fixtures. Start with a local Git hook that runs the same test command as the release job. Cover validation, feature calculations, temporal leakage, training, model reload, Python/JavaScript parity and the existing app tests.
- [ ] Use a local Mac runner for the private workflow. Keep real data, MLflow storage and release credentials off shared runners. Use a local staging directory until the actual PWA hosting destination is configured.
- [ ] After manual approval, automatically resolve the approved numeric version, export, package, test, deploy and smoke-test the PWA. Record the exact app commit, model version, contract version and artifact digest in a release manifest. Update `@champion` after success.
- [ ] Retain the previous compatible app and model together. On failure, restore that bundle, reconcile the alias and verify the phone receives the restored cache on reconnect. An alias change alone cannot update an offline device.

**Done when** a deliberately incompatible model fails before publication and a simulated post-deploy failure restores the last working release without editing files by hand.

**Study** `CI/CD` · `immutable artifacts` · `smoke tests` · `atomic releases` · `rollback`

### 12. Monitor input drift, prediction drift and accuracy

- [ ] Save a local prediction record with issue time, target date, model and feature versions, prediction and baseline. Keep the feature values needed for monitoring locally. Join the final forecast to the actual daily mean after the target day closes. Count missing outcomes separately.
- [ ] Review aggregates on the Mac after a deliberate local transfer. Log monitoring runs in a separate MLflow experiment linked to the deployed version. Start with a rolling 30-day report and always display actual sample counts.

| Signal | Compare | What to investigate |
|---|---|---|
| Input drift | Reference vs recent distributions for sleep, phase and each selected mood count | Changes in habits, app fields or recording behavior |
| Prediction drift | Reference vs recent predictions under the same model version | Whether outputs concentrate or shift |
| Model change | Old and new predictions on the same frozen fixture | Whether a code or model update changed behavior |
| Performance | Rolling MAE and signed error vs persistence on the same labeled dates | Whether forecasts became less useful or systematically high or low |
| Coverage | Eligible days, forecasts, unknown tags and matched outcomes | Whether the pipeline stopped observing part of the history |

#### Population Stability Index exercise

1. Save reference histograms and bin definitions with the release. Start with a few fixed, interpretable bins. For example, split mean sleep into below 6, 6 to below 8 and 8 or more hours. Use separate categories for phases. Include an unknown category.
2. Reuse those bins for the current period. Add 0.5 to each bin count in each sample and normalize each histogram separately. Save raw counts and this smoothing choice alongside the score.
3. For each variable compute `PSI = sum((current_share - reference_share) * ln(current_share / reference_share))`. Record contributions by bin. Skip empty periods. Compare predictions from a fixed model in exactly the same way.
4. Verify identical histograms of equal size give zero, a shifted fixture gives a positive score and empty bins produce finite values. Test that a change in prediction error can occur even when the prediction histogram stays fixed.
5. Treat the current 21 overlapping windows as practice only. Use simulation fixtures to exercise monitoring now. Establish a separate real-data reference later. Calibrate alerts on stable historical periods of comparable size before using thresholds. [PSI depends on sample size and binning](https://www.risk.net/ja/node/7725371).

Distribution drift alone cannot establish that accuracy declined or that the relationship between inputs and energy changed. Investigate rising error against actual outcomes. Keep retraining manual.

**Done when** an MLflow monitoring report identifies which bins moved, how many outcomes were observed and whether MAE worsened relative to the baseline. A drift alert never changes the deployed model.

**Study** `PSI` · `prediction drift` · `concept drift` · `delayed labels` · `monitoring baselines`

## Maintenance drills

Practice these changes one at a time on fixtures. Keep the old release available throughout each drill.

| Change | Update | Evidence before release |
|---|---|---|
| Append more days | DVC snapshot and linked MLflow run | Old snapshot still restores. Compare methods on matching dates. |
| Rename a CSV field | Versioned reader or explicit migration | Old and new fixtures yield the same daily records. |
| Add a mood chip | Keep the current vector fixed. Version the contract if selecting it. | Existing predictions remain stable until a new model is approved. |
| Change window or aggregation | Feature contract, training and JavaScript implementation | Shared examples pass in both runtimes. Rebuild monitoring references. |
| Replace Ridge | Training code, model format and compatible inference implementation | Older apps safely reject unsupported formats. Replay a rollback. |
| Upgrade MLflow | Back up SQLite and artifacts together. Rehearse on a copy. | A historical run, registered version and saved model still load. |

**Final exercise** — Pick a prediction on the phone, find its release manifest, open the exact MLflow version and training run, and restore the Git revision and DVC snapshot. Reproduce the training metrics, then replay the saved local input vector to reproduce the phone prediction. Deploy a compatible change and roll it back.
