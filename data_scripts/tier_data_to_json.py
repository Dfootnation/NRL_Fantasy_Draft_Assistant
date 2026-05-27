import pandas as pd
import json
import os

# --- Configuration ---
# The name of the uploaded CSV file.
INPUT_FILENAME = 'kmeans_2016_position_tiers.csv'
# The desired name for the output JSON file (optional, we will print it to console by default)
OUTPUT_FILENAME = 'kmeans_2016_position_tiers.json'
# --- End Configuration ---

def convert_csv_to_json(input_file):
    """
    Reads a CSV file using pandas and converts it into a JSON array of records.

    The format produced (orient='records') is:
    [{"col1": value1, "col2": value2}, {"col1": value3, "col2": value4}, ...]
    which is perfect for a React table component.
    """
    if not os.path.exists(input_file):
        print(f"Error: The file '{input_file}' was not found.")
        return

    try:
        # 1. Read the CSV file into a pandas DataFrame
        # We assume the first row contains headers.
        df = pd.read_csv(input_file)

        # 2. Convert the DataFrame to a JSON string
        # 'records' orientation outputs a list of JSON objects (one per row)
        # 'indent=4' makes the JSON output human-readable for review (optional)
        json_data = df.to_json(orient='records', indent=4)

        # 3. Print the JSON output to the console
        print("-" * 50)
        print("JSON Output for React Table:")
        print("-" * 50)
        print(json_data)
        print("-" * 50)

        # Optional: Save the JSON to a file
        with open(OUTPUT_FILENAME, 'w') as f:
            f.write(json_data)
        print(f"Also saved JSON data to {OUTPUT_FILENAME}")
        print("-" * 50)


    except Exception as e:
        print(f"An error occurred during conversion: {e}")

# Run the conversion function
if __name__ == "__main__":
    convert_csv_to_json(INPUT_FILENAME)
