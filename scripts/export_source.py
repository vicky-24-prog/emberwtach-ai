"""Package only the reproducible Python source and configuration for Colab."""

from pathlib import Path
import zipfile

with zipfile.ZipFile("source.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for p in Path("ml").rglob("*"):
        if p.suffix in {".py", ".json", ".txt"}:
            z.write(p)
    z.write("backend/requirements.txt")
    z.write("reports/pyro.json")
    z.write("reports/negative-sources.json")
