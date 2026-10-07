"""Read lottery sheets as JSON without changing the source workbook."""

import datetime
import json
import sys

from openpyxl import load_workbook

SHEET_NAMES = ("lottery_results", "max", "max plus", "data_sources")


def serialize(value):
    if isinstance(value, (datetime.datetime, datetime.date)):
        return value.strftime("%Y-%m-%d")
    return value


workbook = load_workbook(sys.argv[1], read_only=True, data_only=True)
try:
    sheets = {
        name: [
            [serialize(value) for value in row]
            for row in workbook[name].iter_rows(values_only=True)
        ]
        for name in SHEET_NAMES
        if name in workbook.sheetnames
    }
    print(json.dumps(sheets, ensure_ascii=False))
finally:
    workbook.close()
