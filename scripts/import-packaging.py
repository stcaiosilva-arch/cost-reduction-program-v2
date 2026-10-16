"""Regenerate the bundled packaging directory from an authorized CSV export."""
import csv
import hashlib
import json
from pathlib import Path

source = Path('data/packaging-dimensions.csv')
raw = source.read_bytes()
with source.open(encoding='utf-8-sig', newline='') as stream:
    rows = list(csv.reader(stream))
expected = ['customer','car','Part No','part NAME','LAST RECEIVED','APPLY DATA','PACKAGING CENTER','BOX CODE','L','W','H','PART QUANTITY PER BOX','CASE CODE','L','W','H','BOX QUANTITY PER CASE']
if rows[1] != expected:
    raise ValueError('Unexpected packaging CSV columns')
version = 'packaging-' + hashlib.sha256(raw).hexdigest()[:12]
records = []
for line, row in enumerate(rows[2:], 3):
    if not any(cell.strip() for cell in row):
        continue
    if len(row) != 17 or not row[2].strip():
        raise ValueError(f'Invalid CSV row {line}')
    def number(index):
        value = float(row[index].replace(',', ''))
        if value < 0 or not value.is_integer():
            raise ValueError(f'Invalid quantity/dimension on row {line}')
        return int(value)
    records.append(dict(id=f'{version}:{line}',partNumber=row[2].strip(),partName=row[3].strip(),application=row[1],center=row[6],applyDate=row[5],lastReceived=row[4],boxCode=row[7],caseCode=row[12],box=dict(length=number(8),width=number(9),height=number(10)),case=dict(length=number(13),width=number(14),height=number(15)),partsPerBox=number(11),boxesPerCase=number(16),sourceRow=line))
target = Path('src/lib/package/packaging-directory.json')
target.write_text(json.dumps(dict(version=version,unit='mm',records=records),ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(f'{len(records)} records, {len(set(r["partNumber"] for r in records))} PNs, {version}')
