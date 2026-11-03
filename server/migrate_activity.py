"""Create activity tables without altering existing data. Run once before serving."""
import json
from .app import config
from .app.db import get_pool

TABLES={'EXERCISE_GROUP','GROUP_MEMBER','GROUP_INVITE','PERSONAL_SCHEDULE','SCHEDULE_SITE','SCHEDULE_ROUTE'}


def main():
    with get_pool().acquire() as conn, conn.cursor() as cur:
        cur.execute('SELECT USER FROM dual')
        if cur.fetchone()[0]!='PLAYLIST':raise RuntimeError('Expected PLAYLIST application schema')
        cur.execute('SELECT table_name FROM user_tables');existing={r[0] for r in cur}
        if TABLES & existing:
            if TABLES <= existing:
                print('Activity schema already exists; no changes made.');return
            raise RuntimeError('Partial activity schema exists; inspect before retrying')
        required={'APP_USER','USER_PROFILE','N_PLACE_SPORT','N_SITE','N_BIKE_ROUTE'}
        if not required<=existing:raise RuntimeError('Existing normalized application schema is required')
        sql='\n'.join(x for x in (config.ROOT_DIR/'data/sql/05_activity.sql').read_text(encoding='utf-8').splitlines() if not x.lstrip().startswith('--'))
        for stmt in sql.split(';'):
            if stmt.strip():cur.execute(stmt.strip())
        conn.commit()
        cur.execute('SELECT COUNT(*) FROM user_tables');total=cur.fetchone()[0]
        print(json.dumps({'created':sorted(TABLES),'total_tables':total,'existing_tables_retained':len(existing)}))


if __name__=='__main__':main()
