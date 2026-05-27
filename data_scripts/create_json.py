import pandas as pd
import json

# Step 1: Read the two CSV files into pandas DataFrames
projections_df = pd.read_csv('projections.csv')
stats_df = pd.read_csv('stats.csv')

# --- REVISED STEP: Map verbose position names to abbreviations ---
position_map = {
    'Fullback': 'FB',
    'Winger': 'WG',
    'Centre': 'C',
    'Five-Eighth': 'FE',
    'Halfback': 'HB',
    'Prop': 'PR',
    'Hooker': 'HK',
    '2nd Row': 'SR',
    'Lock': 'LK',
    'Interchange': 'INT', # We still want to map this for clarity, but it will be filtered out.
    'Replacement': 'REP'  # Same as above.
}

# Apply the mapping to the 'position' column
stats_df['position'] = stats_df['position'].map(position_map).fillna(stats_df['position'])

# --- REVISED STEP: Process the stats data to handle positions ---
# Define a list of valid NRL positions.
# We will use this to filter out non-standard values like 'INT' and 'REP'.
valid_positions = ['FB', 'WG', 'C', 'FE', 'HB', 'PR', 'HK', 'SR', 'LK']

# Filter the stats DataFrame to include only rows with valid positions.
filtered_stats_df = stats_df[stats_df['position'].isin(valid_positions)]

# Group by player_id and aggregate all unique valid positions into a list.
# The `set()` ensures that each position is only listed once.
player_positions = filtered_stats_df.groupby('player_id')['position'].apply(lambda x: list(set(x))).reset_index()
player_positions.rename(columns={'position': 'positions'}, inplace=True)
# ---------------------------------------------------------------------

# Step 2: Merge the two DataFrames on the common player ID
# Merge the projections with the newly created player_positions DataFrame.
merged_df = pd.merge(projections_df, player_positions,
                     left_on='playerId',
                     right_on='player_id',
                     how='left')

# Drop the redundant 'player_id' column
merged_df = merged_df.drop('player_id', axis=1)

# Step 3: Clean and transform the data to match the desired JSON structure
merged_df = merged_df.rename(columns={
    'playerId': 'id',
    'team': 'team',
    'predictedFantasyPointsPerGame': 'projectedFantasyPoints',
    'actualFantasyPointsPerGame': 'fantasyPoints'
})

merged_df['name'] = merged_df['firstName'] + ' ' + merged_df['lastName']

# Ensure 'positions' column exists, and handle any players with no valid positions.
if 'positions' not in merged_df.columns:
    merged_df['positions'] = [[]] * len(merged_df)

final_df = merged_df.drop([
    'firstName',
    'lastName',
    'rank',
    'predictedFantasyPointsSeason',
    'gamesPlayed'
], axis=1)

# Step 4: Convert the DataFrame to a JSON file
final_df.to_json('players.json', orient='records', indent=2)

print("players.json file created successfully!")
