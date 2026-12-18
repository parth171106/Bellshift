"""One atomic publication per revision. No partially updated class timetables."""
import json
import sqlite3
from contextlib import closing
from .school import DAY_ID


class SQLiteStore:
    name = "SQLite"

    def __init__(self, path):
        self.path = path
        with closing(sqlite3.connect(path)) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS days "
                       "(pk TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)")
            db.execute("INSERT OR IGNORE INTO days VALUES (?,0,?)", (DAY_ID, '{"version":0}'))

    def read(self):
        with closing(sqlite3.connect(self.path)) as db:
            return json.loads(db.execute("SELECT data FROM days WHERE pk=?", (DAY_ID,)).fetchone()[0])

    def replace(self, expected, day):
        with closing(sqlite3.connect(self.path)) as db, db:
            return db.execute("UPDATE days SET version=?,data=? WHERE pk=? AND version=?",
                              (expected + 1, json.dumps(day), DAY_ID, expected)).rowcount == 1


class DynamoStore:
    name = "DynamoDB"

    def __init__(self, table):
        self.table = table

    def read(self):
        item = self.table.get_item(Key={"pk": DAY_ID}, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else {"version": 0}

    def replace(self, expected, day):
        # Serialize the snapshot so measured fractional milliseconds round-trip unchanged.
        opts = dict(Item={"pk": DAY_ID, "version": expected + 1, "data": json.dumps(day)},
                    ConditionExpression="attribute_not_exists(pk)")
        if expected:
            opts.update(ConditionExpression="#v = :v", ExpressionAttributeNames={"#v": "version"},
                        ExpressionAttributeValues={":v": expected})
        try:
            self.table.put_item(**opts)
            return True
        except self.table.meta.client.exceptions.ConditionalCheckFailedException:
            return False
