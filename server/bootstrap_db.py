"""Explicitly reset only the PLAYLIST application schema, then load all CSVs."""
import argparse
import json
from pathlib import Path
import oracledb
from .app import config
from .app.repository import TABLES, _read_csv
from .normalize_data import transform, apply, validate


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reset',action='store_true')
    parser.add_argument('--backup-dir',required=True)
    args=parser.parse_args()
    backup=Path(args.backup_dir)
    if not args.reset or not (backup/'counts.json').is_file() or not (backup/'tables.sql').is_file():
        parser.error('Explicit --reset and a completed backup are required')
    source={t:_read_csv(t) for t in TABLES}
    transform(source)
    layout=json.loads((config.ROOT_DIR/'data/v2_site_layout.json').read_text(encoding='utf-8'))
    ids=[p for site in layout for p in site['place_ids']]
    expected={p['place_id'] for p in source['PLACE']}
    if len(ids)!=len(set(ids)) or set(ids)!=expected: raise RuntimeError('V2 site mapping does not cover every CSV place exactly once')
    with oracledb.connect(user=config.ORACLE_USER,password=config.ORACLE_PASSWORD,dsn=config.ORACLE_DSN) as conn:
        cur=conn.cursor();cur.execute('SELECT USER FROM dual')
        if cur.fetchone()[0]!='PLAYLIST': raise RuntimeError('Reset is restricted to PLAYLIST')
        cur.execute('SELECT table_name FROM user_tables');names=[r[0] for r in cur]
        saved=json.loads((backup/'counts.json').read_text(encoding='utf-8'))
        if set(names)!=set(saved): raise RuntimeError('Schema changed after backup; take a fresh backup')
        for name in names:
            cur.execute('SELECT COUNT(*) FROM '+name)
            if cur.fetchone()[0]!=saved[name]: raise RuntimeError('Data changed after backup; take a fresh backup')
        cur.execute('SELECT view_name FROM user_views');views=[r[0] for r in cur]
        for name in views: cur.execute('DROP VIEW '+name)
        for name in names: cur.execute('DROP TABLE '+name+' CASCADE CONSTRAINTS')
        apply(conn)
        for filename in ['04_members.sql','05_activity.sql']:
            sql='\n'.join(x for x in (config.ROOT_DIR/'data/sql'/filename).read_text(encoding='utf-8').splitlines() if not x.lstrip().startswith('--'))
            for statement in sql.split(';'):
                if statement.strip(): cur.execute(statement)
        cur.executemany('INSERT INTO N_SITE VALUES(:1,:2)',[(s['site_id'],s['name']) for s in layout])
        cur.executemany('INSERT INTO N_SITE_PLACE VALUES(:1,:2)',[(p,s['site_id']) for s in layout for p in s['place_ids']])
        conn.commit()
        report=validate(conn)
        cur.execute('SELECT COUNT(*) FROM user_tables');report['total_tables']=cur.fetchone()[0]
        report['csv_files']={t:len(source[t]) for t in TABLES}
        (config.ROOT_DIR/'docs/db-validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        print(json.dumps(report,indent=2))


if __name__=='__main__':main()
