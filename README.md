# NeuroCloak — AI Decision Audit Ledger

NeuroCloak is an audit ledger and evaluation dashboard for machine learning risk decisions. It records model outputs in MongoDB, computes feature attributions and policy rule checks, and presents held-out test set fairness and misclassification-cost trade-offs without hardcoded numbers or synthetic fallback scores.

## Key Features

- **Audit Ledger UI**: Light, rule-driven interface (`#FFFFFF` / `#F3F5F7`, `IBM Plex Sans`, `IBM Plex Mono` for IDs) with **Decisions**, **Test a case**, **Fairness**, **Models**, and **Rules**.
- **Interactive Threshold Strip**: Plots every applicant from the held-out UCI Statlog German Credit test split (`n=200`) by predicted repayment probability `P(good)` across `Under 30` (`n=69`) and `30 and up` (`n=131`). Dragging the threshold updates approval gap, accuracy, and 5:1 misclassification cost in real time.
- **Exact Attributions & Explicit Class Direction**:
  - **Finance (`LogisticRegression`)**: Trained on UCI Statlog German Credit (`N=1,000`) with `age_years`, `age_group`, `personal_status_sex`, and `foreign_worker` excluded from model inputs and retained solely for subgroup fairness audits. Attributions report exact log-odds coefficient contributions.
  - **Healthcare & Industrial (Synthetic)**: Positive/safe class is explicitly `1 - P(high_risk)` (without `demographic_group` in healthcare inputs) and `1 - P(machine_failure)`. Both are labeled as synthetic throughout the API and UI.
- **Strict Input Validation & Auth**:
  - Unknown categorical inputs (e.g. `checking: "banana"`) raise validation errors (`400 Bad Request`).
  - All HTTP and Socket.IO endpoints require valid HS256 JWTs signed with `JWT_SECRET`. Newly registered users always receive `VIEWER` role and can access only their own decisions; admin promotion uses the one-off CLI script `backend/scripts/promote_admin.py`.

## Held-Out Test Evaluation (`backend/train_and_seed_real_models.py`)

Run a fresh evaluation to regenerate the models and the single canonical benchmark file `backend/trained_models/empirical_benchmarks.json`:

```bash
cd backend
python train_and_seed_real_models.py
```

Current held-out 20% test split results (`scikit-learn==1.8.0`, `random_state=42`):

| Domain | Dataset | Model | Threshold | Accuracy | ROC-AUC | Cost (5:1) |
|---|---|---|---|---|---|---|
| Finance | UCI Statlog German Credit (`N=1,000`, `n_test=200`) | `LogisticRegression` (protected cols dropped) | `0.50` / `0.80` (OOF cost-opt) | `71.50%` / `62.50%` | `0.7523` | `173` → `107` |
| Healthcare | Synthetic Clinical Triage (`N=1,500`, `n_test=300`) | `HistGradientBoostingClassifier` (`demographic_group` dropped) | `0.50` | `94.33%` | `0.9587` | — |
| Industrial | Synthetic Sensor Telemetry (`N=1,000`, `n_test=200`, rule-generated) | `RandomForestClassifier` | `0.50` | `100.00%` | `1.0000` | — |

## Quick Start

### 1. Backend (Flask + PyMongo + scikit-learn)

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate  |  Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
python app.py
```

To promote an existing registered user to `ADMIN`:

```bash
cd backend
python scripts/promote_admin.py user@example.com
```

### 2. Frontend (React 19 + Vite + TypeScript)

```bash
cd frontend
npm install
npm run dev
```

## Verification Commands

```bash
# Backend tests
cd backend && python -m pytest tests -v

# Frontend lint, tests, and production build
cd frontend && npm run lint && npm test && npm run build
```

## License

MIT — see [LICENSE](LICENSE).
