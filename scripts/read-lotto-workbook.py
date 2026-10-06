import sys,json,datetime
from openpyxl import load_workbook
wb=load_workbook(sys.argv[1],read_only=True,data_only=True)
def serialize(value):
    if isinstance(value,(datetime.datetime,datetime.date)): return value.strftime('%Y-%m-%d')
    return value
print(json.dumps({name:[[serialize(v) for v in row] for row in wb[name].iter_rows(values_only=True)] for name in ['lottery_results','max','max plus','data_sources'] if name in wb.sheetnames},ensure_ascii=False))
wb.close()
