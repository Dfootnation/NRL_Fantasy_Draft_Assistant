import math
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.preprocessing import StandardScaler
from torch.utils.data import Dataset, DataLoader
from sklearn.metrics import mean_squared_error, r2_score
import torch
import torch.nn as nn

# ----------------------------
# Config
# ----------------------------
DATA_FOLDER = Path("player_stats")
YEARS = [str(y) for y in range(2015, 2026)]  # train on up to 2025
TARGET = "fantasy_points"
PLAYER_COL = "player_id"
FORECAST_YEAR = 2026
MODEL_OUT = "ppr_nn_2026.pt"
PRED_OUT = f"predictions_{FORECAST_YEAR}.csv"

device = torch.device("mps" if torch.backends.mps.is_available() else 
                      "cuda" if torch.cuda.is_available() else "cpu")
print("Device:", device)

# ----------------------------
# Load and clean data
# ----------------------------
dfs = []
for y in YEARS:
    path = DATA_FOLDER / f"player_stats_{y}.csv"
    if path.exists():
        df = pd.read_csv(path)
        df["year"] = int(y)
        dfs.append(df)
df = pd.concat(dfs, ignore_index=True)
print("Loaded rows:", len(df))
df = df.dropna(subset=[TARGET, PLAYER_COL]).reset_index(drop=True)

# ----------------------------
# Aggregate per-player per-year
# ----------------------------
stats_cols = [
    "tries","try_assists","line_breaks","goals","metres_gained","tackles",
    "missed_tackles","tackle_breaks","errors","penalties_conceded",
    "sin_bins","send_offs","minutes","fantasy_points","all_runs","passes"
]

agg_mean = df.groupby([PLAYER_COL,"year"])[stats_cols].mean()
agg_std = df.groupby([PLAYER_COL,"year"])[["fantasy_points"]].std().rename(columns={"fantasy_points":"std_fantasy_points"})
agg = agg_mean.merge(agg_std, on=[PLAYER_COL,"year"], how="left").reset_index()
agg["std_fantasy_points"] = agg["std_fantasy_points"].fillna(0)
agg["usage_rate"] = (agg["all_runs"] + agg["passes"]) / agg["minutes"].replace(0, np.nan)
agg["usage_rate"] = agg["usage_rate"].fillna(0)

# ----------------------------
# Stability & career aggregates
# ----------------------------
eps = 1e-6
agg["stability_index"] = agg["fantasy_points"] / (agg["std_fantasy_points"] + eps)
career_stats = []
for pid, g in agg.groupby(PLAYER_COL):
    g = g.sort_values("year").copy()
    g["career_mean"] = g["fantasy_points"].expanding().mean()
    g["career_std"] = g["fantasy_points"].expanding().std(ddof=0).fillna(0)
    g["career_stability_index"] = g["career_mean"] / (g["career_std"] + eps)
    career_stats.append(g)
agg = pd.concat(career_stats, ignore_index=True)

# ----------------------------
# Recency-weighted & momentum features
# ----------------------------
recency_w = 0.9
agg["weighted_ppg"] = recency_w * agg["fantasy_points"] + (1 - recency_w) * agg["career_mean"]
agg["weighted_stability"] = recency_w * agg["stability_index"] + (1 - recency_w) * agg["career_stability_index"]
agg["delta_last_vs_career"] = agg["fantasy_points"] - agg["career_mean"]
agg["momentum"] = agg.groupby(PLAYER_COL)["fantasy_points"].diff().fillna(0)
agg["momentum_ema"] = agg.groupby(PLAYER_COL)["fantasy_points"].transform(lambda x: x.ewm(span=3, adjust=False).mean()).fillna(0)
agg["inverse_stability_ratio"] = agg["std_fantasy_points"] / (agg["fantasy_points"] + eps)

agg["ppg"] = agg["fantasy_points"]

# ----------------------------
# Lag features
# ----------------------------
feature_cols = stats_cols + [
    "usage_rate","std_fantasy_points","stability_index",
    "career_mean","career_std","career_stability_index",
    "weighted_ppg","weighted_stability","delta_last_vs_career",
    "momentum","momentum_ema","inverse_stability_ratio"
]

rows = []
for pid in agg[PLAYER_COL].unique():
    player_hist = agg[agg[PLAYER_COL] == pid].sort_values("year")
    for i in range(1, len(player_hist)):
        prev = player_hist.iloc[i-1]
        curr = player_hist.iloc[i]
        rows.append({
            "player_id": pid,
            "year": curr["year"],
            "ppg": curr["ppg"],
            "prev_ppg": prev["ppg"],
            **{c: prev[c] for c in feature_cols}
        })
lagged = pd.DataFrame(rows)
print("Lagged dataset:", lagged.shape)

# ----------------------------
# Train (up to 2025) → Forecast 2026
# ----------------------------
train = lagged[lagged["year"] <= 2025].copy()
X_train = train[feature_cols].values
y_train = train["ppg"].values.astype(np.float32)

scaler = StandardScaler()
X_train = scaler.fit_transform(X_train)

# ----------------------------
# Model
# ----------------------------
class NRLDS(Dataset):
    def __init__(self, X, y):
        self.X = torch.tensor(X, dtype=torch.float32)
        self.y = torch.tensor(y, dtype=torch.float32).view(-1,1)
    def __len__(self): return len(self.X)
    def __getitem__(self, idx): return self.X[idx], self.y[idx]

train_loader = DataLoader(NRLDS(X_train, y_train), batch_size=64, shuffle=True)

class NNModel(nn.Module):
    def __init__(self, in_dim, hidden=[256,128,64], dropout=0.2):
        super().__init__()
        layers = []
        last = in_dim
        for h in hidden:
            layers += [nn.Linear(last, h), nn.BatchNorm1d(h), nn.LeakyReLU(), nn.Dropout(dropout)]
            last = h
        layers.append(nn.Linear(last, 1))
        self.net = nn.Sequential(*layers)
    def forward(self, x): return self.net(x)

model = NNModel(X_train.shape[1]).to(device)
criterion = nn.MSELoss()
optimizer = torch.optim.Adam(model.parameters(), lr=5e-4)

# ----------------------------
# Train
# ----------------------------
for epoch in range(150):
    model.train()
    total_loss = 0
    for xb, yb in train_loader:
        xb, yb = xb.to(device), yb.to(device)
        optimizer.zero_grad()
        loss = criterion(model(xb), yb)
        loss.backward()
        optimizer.step()
        total_loss += loss.item()
    print(f"Epoch {epoch+1}: Train Loss {total_loss/len(train_loader):.4f}")

torch.save(model.state_dict(), MODEL_OUT)
print("✅ Model trained and saved.")

# ----------------------------
# Prepare 2026 feature data (based on 2025 stats)
# ----------------------------
forecast_base = agg[agg["year"] == 2025].copy()
forecast_base["year"] = 2026

X_2026 = scaler.transform(forecast_base[feature_cols])
X_2026_tensor = torch.tensor(X_2026, dtype=torch.float32).to(device)

# ----------------------------
# Predict 2026
# ----------------------------
model.eval()
with torch.no_grad():
    forecast_base["predicted_ppg"] = model(X_2026_tensor).cpu().numpy().flatten()

# Blend with previous-year (2025) actual performance
ALPHA = 0.7  # weight on model prediction
BETA = 0.3   # weight on last year's PPG
forecast_base["final_pred_ppg"] = (
    ALPHA * forecast_base["predicted_ppg"] + 
    BETA * forecast_base["ppg"]
)

# ----------------------------
# Boom/Bust classification
# ----------------------------
def boom_bust_tier(v):
    if v < 0.4: return "Rock Solid"
    elif v < 0.8: return "Stable Contributor"
    elif v < 1.2: return "Volatile"
    else: return "Boom/Bust Risk"

forecast_base["boom_bust_tier"] = forecast_base["inverse_stability_ratio"].apply(boom_bust_tier)
forecast_base["inverse_stability_ratio"] = forecast_base["inverse_stability_ratio"].fillna(0)

# ----------------------------
# Save output
# ----------------------------
output_cols = [
    "player_id","first_name","last_name","team","year",
    "final_pred_ppg","inverse_stability_ratio","boom_bust_tier"
]

# Get each player's latest team based on their most recent recorded year
latest_team = (
    df.sort_values(["player_id", "year"])  # sort chronologically
      .groupby("player_id", as_index=False)
      .tail(1)[["player_id", "first_name", "last_name", "team"]]
)

# Merge only the latest team per player into your 2026 predictions
final_2026 = forecast_base.merge(latest_team, on="player_id", how="left")[
    ["player_id", "first_name", "last_name", "team", "year", 
     "final_pred_ppg", "inverse_stability_ratio", "boom_bust_tier"]
]


final_2026.to_csv(PRED_OUT, index=False)
print(f"✅ Saved 2026 forecast predictions to {PRED_OUT}")
