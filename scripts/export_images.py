import os
from datasets import load_dataset

os.makedirs("../assets/images/recipes", exist_ok=True)
ds = load_dataset("worldcuisines/food-kb", split="main")

targets = {
    "Diri djondjon": "diri_ak_djon_djon.jpg",
    "Rice and peas": "diri_kole_pwa_wouj.jpg",
    "Frijoles negros": "diri_blan_sos_pwa_nwa.jpg",
    "Callaloo": "legim_ayisyen_senp.jpg",
}

for row in ds:
    if row["name"] in targets and row.get("image1") is not None:
        img = row["image1"].convert("RGB")
        img.thumbnail((600, 600))
        out = os.path.join("../assets/images/recipes", targets[row["name"]])
        img.save(out, "JPEG", quality=80, optimize=True)
        print("Saved offline photo:", out)