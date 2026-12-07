import json
from datasets import load_dataset

print("Loading worldcuisines/food-kb from Hugging Face...")
ds = load_dataset("worldcuisines/food-kb")

print("\nSplits:", list(ds.keys()))
split_name = list(ds.keys())[0]
data = ds[split_name]
print("Total rows:", len(data))
print("Columns:", data.column_names)
print("\nSample row 0:", {k: str(v)[:120] for k, v in data[0].items()})

# Filter rows mentioning Haiti / Haitian / Ayiti across any text/list field
keywords = ("haiti", "haitian", "haïti", "haïtien", "ayiti", "ayisyen")
haitian_rows = []

for row in data:
    blob = " ".join(str(v).lower() for v in row.values() if v is not None)
    if any(kw in blob for kw in keywords):
        # Strip heavy binary PIL image objects if present so JSON stays clean
        clean = {
            k: (v if isinstance(v, (str, int, float, bool, list, dict, type(None))) else str(v))
            for k, v in row.items()
        }
        haitian_rows.append(clean)

print(f"\nFound {len(haitian_rows)} Haitian-related rows!")
for r in haitian_rows[:15]:
    print("-", r.get("name") or r.get("food_name") or r.get("title") or list(r.values())[:2])

with open("worldcuisines_haiti.json", "w", encoding="utf-8") as f:
    json.dump(haitian_rows, f, ensure_ascii=False, indent=2)

print("\nSaved matches to worldcuisines_haiti.json")